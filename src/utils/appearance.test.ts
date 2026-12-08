import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_APPEARANCE,
  DEFAULT_HOME_SECTIONS,
  computeThemeCssVariables,
  createCustomBlockSection,
  duplicateCustomBlockSection,
  normalizeAppearance,
  removeCustomBlockSection,
  reorderArrayItem,
  reorderHomeSections,
  sanitizeHexColor,
} from './appearance';

describe('appearance customization helpers', () => {
  it('normalizes missing or partial appearance config safely with defaults', () => {
    const normalized = normalizeAppearance({
      colors: {
        presetId: 'custom',
        primaryColor: '#123456',
        accentColor: 'not-a-color',
        secondaryColor: '#abcdef',
        canvasBg: '#f0f4ff',
        headerNavBg: '#111827',
        discountBadgeColor: '#e11d48',
      },
      layout: {
        ...DEFAULT_APPEARANCE.layout,
        heroAutoPlaySeconds: 99,
        desktopGridCols: 5,
      },
    });

    assert.equal(normalized.colors.primaryColor, '#123456');
    assert.equal(normalized.colors.accentColor, DEFAULT_APPEARANCE.colors.accentColor);
    assert.equal(normalized.layout.heroAutoPlaySeconds, 15);
    assert.equal(normalized.layout.desktopGridCols, 5);
    assert.equal(normalized.sections.length, DEFAULT_HOME_SECTIONS.length);
  });

  it('reorders home sections up and down accurately without losing entries', () => {
    const movedDown = reorderHomeSections(DEFAULT_HOME_SECTIONS, 'heroSlider', 'down');
    assert.equal(movedDown[0].id, 'amazingDeals');
    assert.equal(movedDown[1].id, 'heroSlider');
    assert.equal(movedDown.length, DEFAULT_HOME_SECTIONS.length);

    const movedBackUp = reorderHomeSections(movedDown, 'heroSlider', 'up');
    assert.equal(movedBackUp[0].id, 'heroSlider');

    const boundaryNoOp = reorderHomeSections(DEFAULT_HOME_SECTIONS, 'heroSlider', 'up');
    assert.deepEqual(
      boundaryNoOp.map((s) => s.id),
      DEFAULT_HOME_SECTIONS.map((s) => s.id)
    );
  });

  it('reorders generic slide/banner arrays accurately', () => {
    const items = ['a', 'b', 'c'];
    assert.deepEqual(reorderArrayItem(items, 1, 'up'), ['b', 'a', 'c']);
    assert.deepEqual(reorderArrayItem(items, 1, 'down'), ['a', 'c', 'b']);
    assert.deepEqual(reorderArrayItem(items, 0, 'up'), ['a', 'b', 'c']);
  });

  it('validates hex colors and computes CSS variables properly', () => {
    assert.equal(sanitizeHexColor('#0ea5e9', '#000000'), '#0ea5e9');
    assert.equal(sanitizeHexColor('javascript:alert(1)', '#0f2356'), '#0f2356');

    const vars = computeThemeCssVariables({
      ...DEFAULT_APPEARANCE,
      effects: { ...DEFAULT_APPEARANCE.effects, glassBlur: 'high' },
      layout: { ...DEFAULT_APPEARANCE.layout, borderRadius: 'pill' },
    });
    assert.equal(vars['--theme-glass-blur'], '34px');
    assert.equal(vars['--theme-card-radius'], '30px');
    assert.equal(vars['--surface-canvas'], DEFAULT_APPEARANCE.colors.canvasBg);
  });

  it('creates, preserves, resizes, duplicates, and removes custom page builder blocks', () => {
    const customBox = createCustomBlockSection('promo-box');
    customBox.widthMode = 'wide';
    customBox.sizeScale = 'lg';

    const withCustom = [DEFAULT_HOME_SECTIONS[0], customBox, ...DEFAULT_HOME_SECTIONS.slice(1)];
    const normalized = normalizeAppearance({
      ...DEFAULT_APPEARANCE,
      sections: withCustom,
    });

    assert.equal(normalized.sections.length, DEFAULT_HOME_SECTIONS.length + 1);
    assert.equal(normalized.sections[1].id, customBox.id);
    assert.equal(normalized.sections[1].widthMode, 'wide');
    assert.equal(normalized.sections[1].sizeScale, 'lg');
    assert.equal(normalized.sections[1].customBlock?.blockType, 'promo-box');

    const duplicated = duplicateCustomBlockSection(normalized.sections, customBox.id);
    assert.equal(duplicated.length, DEFAULT_HOME_SECTIONS.length + 2);
    assert.notEqual(duplicated[1].id, duplicated[2].id);

    const afterRemove = removeCustomBlockSection(duplicated, customBox.id);
    assert.equal(afterRemove.length, DEFAULT_HOME_SECTIONS.length + 1);

    // Built-in sections cannot be deleted by removeCustomBlockSection
    const safeBuiltin = removeCustomBlockSection(afterRemove, 'heroSlider');
    assert.equal(safeBuiltin.length, afterRemove.length);
  });

  it('normalizes typography settings and computes IRANSansX / Yekan Bakh CSS variables', () => {
    const defaultNormalized = normalizeAppearance({});
    assert.equal(defaultNormalized.typography.fontFamily, 'iransansx');
    assert.equal(defaultNormalized.typography.readabilityScale, 'balanced');
    assert.equal(defaultNormalized.typography.persianNumerals, true);

    const defaultVars = computeThemeCssVariables(defaultNormalized);
    assert.match(defaultVars['--font-persian'], /"IRANSansX"/);
    assert.match(defaultVars['--font-feature-settings'], /"ss02" on/);
    assert.match(defaultVars['--font-tabular-features'], /"ss03" on/);

    const yekanNormalized = normalizeAppearance({
      typography: {
        fontFamily: 'yekanbakh',
        readabilityScale: 'comfortable',
        persianNumerals: false,
      },
    });
    assert.equal(yekanNormalized.typography.fontFamily, 'yekanbakh');
    assert.equal(yekanNormalized.typography.readabilityScale, 'comfortable');
    assert.equal(yekanNormalized.typography.persianNumerals, false);

    const yekanVars = computeThemeCssVariables(yekanNormalized);
    assert.match(yekanVars['--font-persian'], /"Yekan Bakh"/);
    assert.equal(yekanVars['--font-base-size'], '16.5px');
    assert.ok(!yekanVars['--font-feature-settings'].includes('"ss02"'));
  });
});


