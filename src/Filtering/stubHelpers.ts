import { Conf } from "../globals/globals";
import $ from "../platform/$";
import Icon from '../Icons/icon';

export function makeToggleButton(type: 'hide' | 'show', kind: 'reply' | 'thread', onClick) {
  const span = $.el('span', {className: 'stub-icon'});
  const a = $.el('a', {
    className: `${type}-post-button ${type}-${kind}-button`,
    href:      'javascript:;'
  });
  Icon.set(span, type === 'hide' ? 'squareMinus' : 'squarePlus');
  $.add(a, span);
  $.on(a, 'click', onClick);
  return a;
}

export function addReasons(stub, a, reasons, reason?: string) {
  reasons ||= [];
  if (reason) reasons = [...reasons, reason];
  if (!Conf['Filter Reason']) {
    stub.title = reasons.join(' & ');
  } else if (reasons.length) {
    const span = $.el('span', {className: 'stub-reasons'});
    $.add(span, reasons.map(re => $.el('span', {className: 'stub-reason', textContent: re})));
    $.add(a, span);
  }
}
