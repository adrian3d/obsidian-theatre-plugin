import { describe, expect, it, vi } from 'vitest';
import { formatReadingView } from '../../src/reading-view';
import { hueFor } from '../../src/cast';

function rendered(html: string): HTMLElement {
  const el = document.createElement('div');
  el.innerHTML = html;
  return el;
}

describe('formatReadingView', () => {
  it('marque le nom d’une réplique et son paragraphe', () => {
    const el = rendered('<p><strong>HAMLET :</strong> Être ou ne pas être.</p>');

    formatReadingView(el, { colors: false, openSheet: null });

    const strong = el.querySelector('strong')!;
    expect(strong.className).toBe('theatre-character-name');
    expect(el.querySelector('p')!.className).toBe('theatre-character-line');
  });

  it('plusieurs répliques sans ligne vide : chaque nom en début de ligne est une étiquette', () => {
    const el = rendered('<p><strong>HAMLET :</strong> Oui.<br><strong>OPHÉLIE :</strong> Non.<br>Puis <strong>rien</strong>.</p>');

    formatReadingView(el, { colors: false, openSheet: null });

    expect([...el.querySelectorAll('strong')].map(s => s.className)).toEqual(['theatre-character-name', 'theatre-character-name', '']);
  });

  it('du gras au milieu d’une ligne n’est pas un nom', () => {
    const el = rendered('<p>Il dit <strong>HAMLET :</strong> fort.</p>');
    formatReadingView(el, { colors: false, openSheet: null });
    expect(el.querySelector('strong')!.className).toBe('');
    expect(el.querySelector('p')!.className).toBe('');
  });

  it('couleur par personnage : classe et teinte', () => {
    const el = rendered('<p><strong>HAMLET :</strong> Oui.</p>');

    formatReadingView(el, { colors: true, openSheet: null });

    const strong = el.querySelector('strong')!;
    expect(strong.classList.contains('theatre-colored')).toBe(true);
    expect(strong.style.getPropertyValue('--theatre-hue')).toBe(String(hueFor('HAMLET')));
  });

  it('Ctrl+clic sur le nom ouvre la fiche du personnage ; un clic simple, non', () => {
    const el = rendered('<p><strong>OPHÉLIE :</strong> Non.</p>');
    const openSheet = vi.fn();

    formatReadingView(el, { colors: false, openSheet });
    const strong = el.querySelector('strong')!;
    strong.dispatchEvent(new MouseEvent('click'));
    strong.dispatchEvent(new MouseEvent('click', { ctrlKey: true }));

    expect(strong.getAttribute('title')).toBe('Ctrl/⌘+clic : fiche du personnage');
    expect(openSheet).toHaveBeenCalledOnce();
    expect(openSheet).toHaveBeenCalledWith('OPHÉLIE');
  });

  it('paragraphe réduit à une emphase : didascalie', () => {
    const el = rendered('<p><em>Il sort.</em></p><p><em>Il</em> sort.</p>');
    formatReadingView(el, { colors: false, openSheet: null });
    expect([...el.querySelectorAll('p')].map(p => p.className)).toEqual(['theatre-stage-direction', '']);
  });
});
