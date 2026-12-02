import { describe, expect, it, vi } from 'vitest';
import { scriptToHtml } from '../../src/pdf-exporter';
import { applyLayout, type LayoutOptions } from '../../src/layout';
import { laidToHtml, layoutCss } from '../../src/layout-html';
import { buildScript } from '../../src/script';
import { NO_EXTRAS, SAMPLE_CAST, SAMPLE_PLAY, SAMPLE_TITLE, presetOptions } from './helpers/sample-play';

vi.mock('../../src/export-notice');

const laid = (o: LayoutOptions, extras = {}) => applyLayout(buildScript(SAMPLE_PLAY, SAMPLE_CAST, { ...NO_EXTRAS, ...extras }), o);

describe('scriptToHtml', () => {
  it('assemble un document HTML : CSS d’impression sans portée, conteneur des pages vide, flux à mettre en pages', () => {
    const o = presetOptions('manuscript');
    const items = laid(o);

    expect(scriptToHtml(items, SAMPLE_TITLE, o)).toBe(
      `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Le Château d'Elseneur</title>`
      + `<style>${layoutCss(o, '')}</style></head><body>\n<div id="pages"></div>\n<div id="flow">\n${laidToHtml(items, o)}\n</div>\n</body></html>`,
    );
  });

  it('échappe & et < dans le titre du document, pas les guillemets', () => {
    const html = scriptToHtml([], 'Tom & "Jerry" <2>', presetOptions('manuscript'));

    expect(html).toContain('<title>Tom &amp; "Jerry" &lt;2></title>');
  });

  it.each([
    ['manuscript', '210mm 297mm'],
    ['edition', '148mm 210mm'],
    ['submission', '210mm 297mm'],
    ['us', '215.9mm 279.4mm'],
    ['prompt-book', '210mm 297mm'],
  ])('« %s » : format de page %s', (id, size) => {
    const o = presetOptions(id);

    expect(scriptToHtml(laid(o), SAMPLE_TITLE, o)).toContain(`<style>@page { size: ${size}; margin: 0; }`);
  });

  it('porte l’acte et la scène de chaque bloc pour l’en-tête de sa page', () => {
    const o = presetOptions('prompt-book');
    const html = scriptToHtml(laid(o), SAMPLE_TITLE, o);

    expect(html).toContain('<h1 class="title" data-act="" data-scene="" data-act-no="0" data-scene-no="0">Le Château d\'Elseneur</h1>');
    expect(html).toContain('<h2 class="act" data-act="Acte II - Le cimetière" data-scene="" data-act-no="2" data-scene-no="0">Acte II - Le cimetière</h2>');
    expect(html).toContain('<p class="character" data-act="Acte II - Le cimetière" data-scene="Scène 1 - La fosse" data-act-no="2" data-scene-no="1"><span class="no">8</span>POLONIUS</p>');
  });

  it('retient le document complet de l’édition, avec liste des personnages et typographie', () => {
    const o = presetOptions('edition');
    const html = scriptToHtml(laid(o, { includeCharacterList: true, includeSceneCast: true, frenchTypography: true }), SAMPLE_TITLE, o);

    expect(html).toMatchSnapshot();
  });
});
