const test = require('node:test')
const assert = require('node:assert/strict')
const { pathToFileURL } = require('node:url')
const { chromium } = require('playwright-core')

async function open(browser, file, width) {
  const page = await browser.newPage({
    viewport: { width, height: 800 },
    reducedMotion: width === 320 ? 'reduce' : 'no-preference'
  })
  page.setDefaultTimeout(4000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(pathToFileURL(file).href)
  assert.deepEqual(errors, [])
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  return page
}

async function finish(page) {
  await page.evaluate(() => Promise.all(document.getAnimations().map(a => a.finished)).then(() => true))
}

test('Disclosure and underline respect motion preferences', { timeout: 30000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' })
  t.after(() => browser.close())

  for (const width of [320, 1280]) {
    const page = await open(browser, 'disclosure.html', width)
    const icon = () => page.locator('.icon').evaluate(el => {
      const style = getComputedStyle(el, '::after')
      return [style.transform, style.transitionDuration]
    })
    const duration = width === 320 ? '0s' : '0.18s'
    assert.deepEqual(await icon(), ['matrix(0, 1, -1, 0, 0, 0)', duration])
    await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')
    assert.ok(await page.locator('details[open] p').isVisible())
    await finish(page)
    assert.deepEqual(await icon(), ['matrix(1, 0, 0, 1, 0, 0)', duration])
    await page.locator('summary').click()
    await finish(page)
    assert.equal((await icon())[0], 'matrix(0, 1, -1, 0, 0, 0)')
    await page.close()

    const links = await open(browser, 'underline.html', width)
    const size = () => links.locator('a').evaluate(el => getComputedStyle(el).backgroundSize)
    assert.equal(await size(), '25% 2px')
    if (width === 320) await links.keyboard.press('Tab')
    else await links.locator('a').hover()
    await finish(links)
    assert.equal(await size(), '100% 2px')
    await links.close()
  }
})
