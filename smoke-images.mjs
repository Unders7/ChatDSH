import { pageImages } from './search.js'

const html = `<!doctype html><html><body>
<img src="/media/hero.jpg" alt="A mountain">
<img data-src="https://cdn.example.com/chart.png" alt=" Chart ">
<img src="data:image/png;base64,AAAA" alt="inline">
<img src="/assets/logo.png" alt="logo">
<img src="/img/spacer.gif" alt="">
<img src="http://insecure.example.com/a.png" alt="http">
<img srcset="https://cdn.example.com/set-1.webp 1x, https://cdn.example.com/set-2.webp 2x" alt="set">
<img src="/icon.svg" alt="svg">
<img src="/second.jpg" alt="Second">
<img src="/third.jpg" alt="Third">
<img src="/fourth.jpg" alt="Fourth">
</body></html>`

const body = { kind: 'html', content: html }
console.log(JSON.stringify(pageImages(body, 'https://example.com/news/story'), null, 2))
console.log('relative base:', JSON.stringify(pageImages(
  { kind: 'html', content: '<img src="pics/a.jpg" alt="A">' },
  'https://example.com/news/',
)))
console.log('text body:', JSON.stringify(pageImages({ kind: 'text', content: 'no html' }, 'https://example.com')))
