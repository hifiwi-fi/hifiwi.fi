import { test, expect } from '@playwright/test'

const pages = [
  { name: 'home', path: '/', heading: 'HifiWi.fi', canonical: '/' },
  { name: 'blog', path: '/blog/', heading: 'Recent Blog Posts' },
  { name: 'archive-2023', path: '/blog/2023/', heading: '2023 Blog Posts' },
  { name: 'archive-2025', path: '/blog/2025/', heading: '2025 Blog Posts' },
  { name: 'introduction', path: '/blog/2023/introducing-hifiwifi/', canonical: '/blog/2023/introducing-hifiwifi/' },
  { name: 'gumcast', path: '/blog/2025/gumcast-ceases-operation/', canonical: '/blog/2025/gumcast-ceases-operation/' }
]

for (const entry of pages) {
  test(entry.name, async ({ page, baseURL, colorScheme, browserName }, testInfo) => {
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => {
      if (message.type() === 'error') errors.push(message.text())
    })
    page.on('response', response => {
      if (response.url().startsWith(baseURL) && response.status() >= 400) {
        errors.push(`${response.status()} ${response.url()}`)
      }
    })
    // Keep local verification deterministic and avoid recording analytics visits.
    await page.route('**/*', route => {
      if (new URL(route.request().url()).origin === baseURL) return route.continue()
      return route.fulfill({ status: 200, body: '', contentType: 'text/plain' })
    })

    const response = await page.goto(entry.path)
    expect(response.status()).toBe(200)
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(entry.canonical ? 1 : 0)
    if (entry.canonical) {
      await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute('href', `https://hifiwi.fi${entry.canonical}`)
    }
    await expect(page.locator('main')).toBeVisible()
    await expect(page.locator('h1')).toHaveCount(1)
    if (entry.heading) await expect(page.locator('h1')).toHaveAccessibleName(entry.heading)
    if (entry.name === 'home') {
      await expect(page.locator('h1 .site-logo img')).toHaveAttribute('alt', 'HifiWi.fi')
      await expect(page.locator('h1')).toHaveText('')
      await expect(page.locator('h1 + p')).toHaveText('High-fidelity internet products. Welcome.')
      const mark = page.locator('.site-logo')
      if (colorScheme === 'dark') {
        const textColor = await page.locator('body').evaluate(element => window.getComputedStyle(element).color)
        await expect(mark).toHaveCSS('background-color', textColor)
        expect(await mark.evaluate(element => window.getComputedStyle(element).maskImage)).toContain('hifiwifi-logo-white-ink-alpha.webp')
        await expect(mark.locator('img')).toHaveCSS('opacity', '0')
      } else {
        await expect(mark).toHaveCSS('mask-image', 'none')
        await expect(mark.locator('img')).toHaveCSS('opacity', '1')
      }
    }
    await expect(page.locator('body > footer')).toBeVisible()
    await expect(page.locator('link[rel="stylesheet"][href*="globals/global-"]')).toHaveCount(1)
    await expect(page.locator('link[href*="domstack-defaults"]')).toHaveCount(0)
    await page.evaluate(() => document.fonts.ready)

    const layout = await page.evaluate(() => ({
      width: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
      brokenImages: [...document.images].filter(image => !image.complete || image.naturalWidth === 0).map(image => image.src),
      dark: window.matchMedia('(prefers-color-scheme: dark)').matches,
      background: window.getComputedStyle(document.body).getPropertyValue('--background').trim(),
      expectedBackground: window.getComputedStyle(document.body).getPropertyValue(
        window.matchMedia('(prefers-color-scheme: dark)').matches ? '--dark-background' : '--light-background'
      ).trim()
    }))
    expect(layout.scrollWidth).toBeLessThanOrEqual(layout.width)
    expect(layout.brokenImages).toEqual([])
    expect(layout.dark).toBe(colorScheme === 'dark')
    expect(layout.background).not.toBe('')
    expect(layout.background).toBe(layout.expectedBackground)
    expect(errors).toEqual([])
    expect(await page.locator('html').evaluate(element => window.getComputedStyle(element).backgroundImage)).not.toBe('none')
    await expect(page.locator('html')).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')

    const logo = page.locator('.site-logo img, .author-info img')
    if (await logo.count()) {
      expect(await logo.evaluate(image => image.currentSrc)).toContain(`hifiwifi-logo-theme-${colorScheme}.webp`)
      const colors = await logo.evaluate(image => {
        const canvas = document.createElement('canvas')
        canvas.width = image.naturalWidth
        canvas.height = image.naturalHeight
        const context = canvas.getContext('2d')
        context.drawImage(image, 0, 0)
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
        let opaquePixel
        for (let index = 0; index < pixels.length; index += 4) {
          if (pixels[index + 3] === 255) {
            opaquePixel = Array.from(pixels.slice(index, index + 3))
            break
          }
        }
        const swatch = document.createElement('span')
        swatch.style.color = window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'var(--text)'
          : 'var(--link-text)'
        document.body.append(swatch)
        const expected = window.getComputedStyle(swatch).color
        swatch.remove()
        return { actual: `rgb(${opaquePixel.join(', ')})`, expected }
      })
      expect(colors.actual).toBe(colors.expected)
    }

    await page.screenshot({ path: testInfo.outputPath(`${entry.name}.png`), fullPage: true })
    await testInfo.attach(entry.name, { path: testInfo.outputPath(`${entry.name}.png`), contentType: 'image/png' })
    if (entry.name === 'home') {
      await page.locator('.site-logo').screenshot({ path: testInfo.outputPath('logo.png') })
      await testInfo.attach('Logo on site background', { path: testInfo.outputPath('logo.png'), contentType: 'image/png' })
    }

    // WebKit on macOS uses Option-Tab to include links in keyboard navigation.
    await page.keyboard.press(browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab')
    await expect(page.locator(':focus')).toBeVisible()
    const focusVisible = await page.locator(':focus').evaluate(element => {
      const style = window.getComputedStyle(element)
      return element.matches(':focus-visible') && style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0
    })
    expect(focusVisible).toBe(true)

    if (entry.name === 'home') {
      const oppositeScheme = colorScheme === 'dark' ? 'light' : 'dark'
      await page.emulateMedia({ colorScheme: oppositeScheme })
      await expect.poll(() => logo.evaluate(image => image.currentSrc)).toContain(`hifiwifi-logo-theme-${oppositeScheme}.webp`)

      await page.emulateMedia({ media: 'print', colorScheme: 'dark' })
      await expect(logo).toHaveCSS('filter', 'brightness(0)')
      await expect(logo).toHaveCSS('opacity', '1')
      await expect(page.locator('.site-logo')).toHaveCSS('mask-image', 'none')
      await expect(page.locator('html')).toHaveCSS('background-image', 'none')
      await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
      await expect(page.locator('body')).toHaveCSS('background-image', 'none')
      await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(255, 255, 255)')

      const referral = '/?ref=blog.thenotification.app'
      expect((await page.goto(referral)).status()).toBe(200)
      await expect(page).toHaveURL(`${baseURL}${referral}`)
      await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute('href', 'https://hifiwi.fi/')
    }
  })
}
