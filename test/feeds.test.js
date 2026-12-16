import assert from 'node:assert/strict'
import test from 'node:test'
import { create } from 'xmlbuilder2'
import feedsTemplate from '../src/feeds.template.js'

test('generates JSON Feed 1.1 and equivalent Atom endpoints', async () => {
  const html = '<p>Fish &amp; chips ]]> tasty</p>'
  const outputs = []
  for await (const output of feedsTemplate({
    vars: {
      siteName: 'Example',
      siteDescription: 'Example feed',
      siteUrl: 'https://example.com',
      authorName: 'Author',
      authorUrl: 'https://example.com/author',
      authorImgUrl: 'https://example.com/avatar.png'
    },
    data: {
      feedItems: [{
        id: 'https://example.com/post',
        url: 'https://example.com/post',
        title: 'Post',
        date_published: '2025-01-01T00:00:00Z',
        content_html: html
      }]
    }
  })) outputs.push(output)

  const json = JSON.parse(outputs[0].content)
  assert.equal(json.version, 'https://jsonfeed.org/version/1.1')
  assert.equal(json.authors[0].name, 'Author')
  assert.equal(json.items[0].content_html, html)
  assert.equal(outputs[1].outputName, 'feed.xml')
  assert.equal(outputs[2].outputName, 'atom.xml')
  assert.equal(outputs[1].content, outputs[2].content)

  const atom = create(outputs[1].content).doc().node
  assert.equal(atom.documentElement.namespaceURI, 'http://www.w3.org/2005/Atom')
  assert.equal(atom.getElementsByTagName('content')[0].textContent, html)
  assert.equal(atom.getElementsByTagName('author')[0].getElementsByTagName('name')[0].textContent, 'Author')
})
