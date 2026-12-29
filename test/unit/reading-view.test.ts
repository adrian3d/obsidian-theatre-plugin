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

    formatReadingView(el, { hue: null, openSheet: null });

    const strong = el.querySelector('strong')!;
    expect(strong.className).toBe('theatre-character-name');
    expect(el.querySelector('p')!.className).toBe('theatre-character-line');
  });

  it('plusieurs répliques sans ligne vide : chaque nom en début de ligne est une étiquette', () => {
    const el = rendered('<p><strong>HAMLET :</strong> Oui.<br><strong>OPHÉLIE :</strong> Non.<br>Puis <strong>rien</strong>.</p>');

    formatReadingView(el, { hue: null, openSheet: null });

    expect([...el.querySelectorAll('strong')].map(s => s.className)).toEqual(['theatre-character-name', 'theatre-character-name', '']);
  });

  it('du gras au milieu d’une ligne n’est pas un nom', () => {
    const el = rendered('<p>Il dit <strong>HAMLET :</strong> fort.</p>');
    formatReadingView(el, { hue: null, openSheet: null });
    expect(el.querySelector('strong')!.className).toBe('');
    expect(el.querySelector('p')!.className).toBe('');
  });

  it('couleur par personnage : classe et teinte', () => {
    const el = rendered('<p><strong>HAMLET :</strong> Oui.</p>');

    formatReadingView(el, { hue: hueFor, openSheet: null });

    const strong = el.querySelector('strong')!;
    expect(strong.classList.contains('theatre-colored')).toBe(true);
    expect(strong.style.getPropertyValue('--theatre-hue')).toBe(String(hueFor('HAMLET')));
  });

  it('Ctrl+clic sur le nom ouvre la fiche du personnage ; un clic simple, non', () => {
    const el = rendered('<p><strong>OPHÉLIE :</strong> Non.</p>');
    const openSheet = vi.fn();

    formatReadingView(el, { hue: null, openSheet });
    const strong = el.querySelector('strong')!;
    strong.dispatchEvent(new MouseEvent('click'));
    strong.dispatchEvent(new MouseEvent('click', { ctrlKey: true }));

    expect(strong.getAttribute('title')).toBe('Ctrl/⌘+clic : fiche du personnage');
    expect(openSheet).toHaveBeenCalledOnce();
    expect(openSheet).toHaveBeenCalledWith('OPHÉLIE');
  });

  it('paragraphe réduit à une emphase : didascalie', () => {
    const el = rendered('<p><em>Il sort.</em></p><p><em>Il</em> sort.</p>');
    formatReadingView(el, { hue: null, openSheet: null });
    expect([...el.querySelectorAll('p')].map(p => p.className)).toEqual(['theatre-stage-direction', '']);
  });

  it('conserve la mise en forme quand les lignes portent des contrôles de note', () => {
    const el = rendered('<p><span class="theatre-reader-line"><button class="theatre-line-note-add">+</button><strong>HAMLET :</strong> Oui.</span></p><p><span class="theatre-reader-line"><button class="theatre-line-note-add">+</button><em>Il sort.</em></span></p>');
    formatReadingView(el, { hue: null, openSheet: null });

    expect(el.querySelector('strong')!.className).toBe('theatre-character-name');
    expect(el.querySelectorAll('p')[0].className).toBe('theatre-character-line');
    expect(el.querySelectorAll('p')[1].className).toBe('theatre-stage-direction');
  });
});
