import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCustomFontCss,
  detectFontFormat,
  inferFontWeightFromFilename,
  validateFontUploadPayload,
  type StoredFontAsset,
} from './fonts';

describe('custom webfont helpers (IRANSansX & Yekan Bakh)', () => {
  it('infers all IRANSansX and Yekan Bakh static and variable weights from filenames', () => {
    assert.equal(inferFontWeightFromFilename('IRANSansX-Thin.woff2'), '100');
    assert.equal(inferFontWeightFromFilename('IRANSansX-UltraLight.woff2'), '200');
    assert.equal(inferFontWeightFromFilename('IRANSansX-Light.woff2'), '300');
    assert.equal(inferFontWeightFromFilename('IRANSansX-Regular.woff2'), '400');
    assert.equal(inferFontWeightFromFilename('IRANSansX-Medium.woff2'), '500');
    assert.equal(inferFontWeightFromFilename('IRANSansX-DemiBold.woff2'), '600');
    assert.equal(inferFontWeightFromFilename('IRANSansX-Bold.woff2'), '700');
    assert.equal(inferFontWeightFromFilename('IRANSansX-ExtraBold.woff2'), '800');
    assert.equal(inferFontWeightFromFilename('IRANSansX-Black.woff2'), '900');
    assert.equal(inferFontWeightFromFilename('IRANSansXVF.woff2'), '100 950');
    assert.equal(inferFontWeightFromFilename('YekanBakh-VF.woff2'), '100 950');
    assert.equal(inferFontWeightFromFilename('YekanBakh-SemiBold.woff2'), '600');
  });

  it('validates font file format and WOFF2 magic header safely', () => {
    assert.equal(detectFontFormat('IRANSansX-Bold.woff2')?.format, 'woff2');
    assert.equal(detectFontFormat('IRANSansX-Bold.woff')?.format, 'woff');
    assert.equal(detectFontFormat('malicious.js'), null);

    // Valid wOF2 signature padded to >128 bytes
    const validBuf = Buffer.concat([Buffer.from('wOF2', 'ascii'), Buffer.alloc(200, 1)]);
    const okResult = validateFontUploadPayload({
      family: 'iransansx',
      fileName: 'IRANSansX-Bold.woff2',
      dataBase64: validBuf.toString('base64'),
    });
    assert.equal(okResult.ok, true);
    if (okResult.ok) {
      assert.equal(okResult.asset.weight, '700');
      assert.equal(okResult.asset.format, 'woff2');
    }

    // Invalid signature rejected
    const badBuf = Buffer.concat([Buffer.from('NOPE', 'ascii'), Buffer.alloc(200, 1)]);
    const badResult = validateFontUploadPayload({
      family: 'iransansx',
      fileName: 'IRANSansX-Bold.woff2',
      dataBase64: badBuf.toString('base64'),
    });
    assert.equal(badResult.ok, false);
  });

  it('builds @font-face CSS prioritizing woff2 before woff with font-display: swap', () => {
    const uploaded: StoredFontAsset[] = [
      {
        key: 'iransansx__IRANSansX-Regular.woff',
        family: 'iransansx',
        fileName: 'IRANSansX-Regular.woff',
        weight: '400',
        format: 'woff',
        mimeType: 'font/woff',
        sizeBytes: 30000,
        dataBase64: '',
        updatedAt: new Date().toISOString(),
      },
      {
        key: 'iransansx__IRANSansX-Regular.woff2',
        family: 'iransansx',
        fileName: 'IRANSansX-Regular.woff2',
        weight: '400',
        format: 'woff2',
        mimeType: 'font/woff2',
        sizeBytes: 18000,
        dataBase64: '',
        updatedAt: new Date().toISOString(),
      },
    ];

    const css = buildCustomFontCss(uploaded, []);
    assert.match(css, /font-family:\s*'IRANSansX'/);
    assert.match(css, /font-display:\s*swap/);
    const idxWoff2 = css.indexOf("format('woff2')");
    const idxWoff = css.indexOf("format('woff')");
    assert.ok(idxWoff2 > -1 && idxWoff > idxWoff2, 'woff2 should appear before woff');
  });
});
