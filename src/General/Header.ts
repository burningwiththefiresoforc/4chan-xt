import Redirect from "../Archive/Redirect";
import Notice, { noticesRoot } from "../classes/Notice";
import { Conf, d, doc, E, g } from "../globals/globals";
import PageReady from "../main/PageReady";
import CatalogLinks from "../Miscellaneous/CatalogLinks";
import $ from "../platform/$";
import $$ from "../platform/$$";
import BoardConfig from "./BoardConfig";
import Get from "./Get";
import UI from "./UI";
import meta from '../../package.json';
import Icon from "../Icons/icon";

/*
 * decaffeinate suggestions:
 * DS102: Remove unnecessary code created because of implicit returns
 * DS104: Avoid inline assignments
 * Full docs: https://github.com/decaffeinate/decaffeinate/blob/main/docs/suggestions.md
 */

const headerBar = $.el('div', {id: 'header-bar'});
const headerShortcuts = $.el('span', {id: 'shortcuts'});
const hoverUI = $.el('div', {id: 'hoverUI'});
const scrollMarker = $.el('div', {id: 'scroll-marker'});
const headerInputs: Record<string, HTMLInputElement> = {};
let headerBoardList, bottomBoardList, catalogLinksToggle, previousOffset;

const BAR_VISIBILITY_OPTIONS = {
  message: (hide: boolean) => `The header bar will ${hide ? 'automatically hide itself.' : 'remain visible.'}`,
};

// key, label, setter, apply on init, toggle options
const BOOLEANS: [string, string, (v: boolean) => void, boolean, object?][] = [
  ['Fixed Header',               'Fixed Header',               setBarFixed,         true],
  ['Header auto-hide',           'Auto-hide header',           setBarVisibility,    true, BAR_VISIBILITY_OPTIONS],
  ['Header auto-hide on scroll', 'Auto-hide header on scroll', setHideBarOnScroll,  true, {closeMenu: false}],
  ['Bottom Header',              'Bottom header',              setBarPosition,      false],
  ['Centered links',             'Centered links',             setLinkJustify,      true],
  ['Bottom Board List',          'Hide bottom board list',     setFooterVisibility, true, {
    message: (hide: boolean) => hide ? 'The bottom navigation will now be hidden.' : 'The bottom navigation will remain visible.',
  }],
  ['Shortcut Icons',             'Shortcut Icons',             setShortcutIcons,    true],
  ['Custom Board Navigation',    'Custom board navigation',    setCustomNav,        false, {closeMenu: false}],
];

function applySetting(key: string, setter: (v: boolean) => void, value: boolean) {
  const input = headerInputs[key]; // may not exist yet
  if (input) input.checked = value;
  setter(value);
}

const makeToggle = (key: string, setter: (v: boolean) => void, { closeMenu = true, message }: { closeMenu?: boolean, message?: (v: boolean) => string } = {}) =>
  function (this: HTMLElement) {
    if (closeMenu) $.event('CloseMenu');
    const value = this.nodeName === 'INPUT' ? (this as HTMLInputElement).checked : !Conf[key];
    applySetting(key, setter, value);
    Conf[key] = value;
    $.set(key, value);
    if (message) new Notice('info', message(value), 2);
  };

const toggleClasses = (condition, ...targets) => {
  for (const [el, ...classes] of targets)
    condition ? $.addClass(el, ...classes) : $.rmClass(el, ...classes);
};

function setShortcutIcons(show) { toggleClasses(show, [doc, 'shortcut-icons']); }

function setBarFixed(fixed) { toggleClasses(fixed, [doc, 'fixed'], [headerBar, 'dialog']); }

function setLinkJustify(centered) { toggleClasses(centered, [doc, 'centered-links']); }

function setFooterVisibility(hide) { doc.classList.toggle('hide-bottom-board-list', hide); }

function setBarVisibility(hide) {
  $.event('CloseMenu');
  toggleClasses(hide, [headerBar, 'autohide'], [doc, 'autohide']);
}

function setBarPosition(bottom) {
  $.event('CloseMenu');
  $.addClass(doc, bottom ? 'bottom-header' : 'top-header');
  $.rmClass(doc, bottom ? 'top-header' : 'bottom-header');
  $[bottom ? 'after' : 'add'](headerBar, noticesRoot);
}

function hideBarOnScroll() {
  const offsetY = window.scrollY;
  toggleClasses(offsetY > (previousOffset || 0), [headerBar, 'autohide', 'scroll']);
  previousOffset = offsetY;
}

function setHideBarOnScroll(hide) {
  if (hide) {
    $.on(window, 'scroll', hideBarOnScroll);
    return;
  }
  $.off(window, 'scroll', hideBarOnScroll);
  $.rmClass(headerBar, 'scroll');
  headerBar.classList.toggle('autohide', Conf['Header auto-hide']);
}

function setCustomNav(show) {
  const cust = $('#custom-board-list', headerBar);
  const full = $('#full-board-list',   headerBar);
  const btn = $('.hide-board-list-container', full);
  cust.hidden = !show;
  full.hidden = show;
  btn.hidden = !show;
}

function toggleBoardList() {
  const custom = $('#custom-board-list', headerBar);
  const full   = $('#full-board-list',   headerBar);
  const showBoardList = !full.hidden;
  custom.hidden = !showBoardList;
  full.hidden   =  showBoardList;
}

function markCurrentBoard(list) {
  for (const a of $$('a', list)) {
    if ((a.hostname === location.hostname) && (a.pathname.split('/')[1] === g.BOARD.ID)) a.className = 'current';
  }
  CatalogLinks.setLinks(list);
}

function setBoardList() {
  headerBoardList = $.el('span', {id: 'board-list'});
  $.extend(headerBoardList, {innerHTML: "<span id=\"custom-board-list\"></span><span id=\"full-board-list\" hidden><span class=\"hide-board-list-container brackets-wrap\"><a href=\"javascript:;\" class=\"hide-board-list-button\">&nbsp;-&nbsp;</a></span> <span class=\"boardList\"></span></span>"});

  $.on($('.hide-board-list-button', headerBoardList), 'click', toggleBoardList);

  $.prepend(headerBar, [headerBoardList, headerShortcuts]);

  setCustomNav(Conf['Custom Board Navigation']);
  generateBoardList(Conf.boardnav);

  $.sync('boardnav', generateBoardList);
}

function generateFullBoardList() {
  const nodes = g.SITE.transformBoardList
    ? g.SITE.transformBoardList()
    : [...$(g.SITE.selectors.boardList).cloneNode(true).childNodes];
  const fullBoardList = $('.boardList', headerBoardList);
  $.add(fullBoardList, nodes);
  markCurrentBoard(fullBoardList);
}

function generateBoardList(boardnav: string) {
  if (!boardnav) return;
  const list = $('#custom-board-list', headerBoardList);
  $.rmAll(list);
  boardnav = boardnav.replace(/(\r\n|\n|\r)/g, ' ');
  const segments = boardnav.split(/(\{\{(?:"[^"]+")?|\}\})/);
  const spanStack = [];
  let currentContainer = list;
  segments.forEach(segment => {
    if (segment.startsWith('{{')) {
      const span = $.el('span');
      $.add(currentContainer, span);
      spanStack.push(span);
      currentContainer = span;
      if (segment.length > 2) span.className = segment.slice(3, -1);
    } else if (segment === '}}') {
      spanStack.pop();
      currentContainer = spanStack.length > 0
        ? spanStack[spanStack.length - 1] : list;
    } else {
      const re = /[\w@]+(-(all|title|replace|full|index|catalog|archive|expired|nt|(mode|sort|text):"[^"]+"(,"[^"]+")?))*|[^\w@]+/g;
      for (const t of segment.match(re) || []) currentContainer.appendChild(mapBoardNavItem(t));
    }
  });
  CatalogLinks.setLinks(list);
}

function applyNewTab(a, t) {
  if (/-nt/.test(t)) {
    a.target = '_blank';
    a.rel = 'noopener';
  }
}

function mapBoardNavItem(t) {
  if (/^[^\w@]/.test(t)) return $.tn(t);
  let a, href, m, url, urlV;

  let text = (url = null);
  t = t.replace(/-text:"([^"]+)"(?:,"([^"]+)")?/g, (m0, m1, m2) => {
    text = m1;
    url  = m2;
    return '';
  });

  let indexOptions = [];
  t = t.replace(/-(?:mode|sort):"([^"]+)"/g, (m0, m1) => {
    indexOptions.push(m1.toLowerCase().replace(/\ /g, '-'));
    return '';
  });
  indexOptions = indexOptions.join('/');

  if (/^toggle-all/.test(t)) {
    a = $.el('a', {
      className: 'show-board-list-button',
      textContent: text || '+',
      href: 'javascript:;'
    });
    $.on(a, 'click', toggleBoardList);
    return a;
  }

  if (/^external/.test(t)) {
    a = $.el('a', {
      href: url || 'javascript:;',
      textContent: text || '+',
      className: 'external'
    });
    applyNewTab(a, t);
    return a;
  }

  let boardID = t.split('-')[0];
  if (boardID === 'current') {
    if (location.hostname === 'boards.4chan.org') {
      boardID = g.BOARD.ID;
    } else {
      a = $.el('a', {
        href: `/${g.BOARD.ID}/`,
        textContent: text || decodeURIComponent(g.BOARD.ID),
        className: 'current'
      });
      applyNewTab(a, t);
      if (/-index/.test(t)) {
        a.dataset.only = 'index';
      } else if (/-catalog/.test(t)) {
        a.dataset.only = 'catalog';
        a.href += 'catalog.html';
      } else if (/-(archive|expired)/.test(t)) {
        a = a.firstChild; // Its text node.
      }
      return a;
    }
  }

  if (boardID === '@') {
    a = $.el('a', {
      href: 'https://x.com/4chan',
      title: '4chan Twitter',
      className: 'navSmall',
      textContent: '@'
    });
  } else {
    a = $.el('a', {
      href: `//boards.4chan.org/${boardID}/`,
      textContent: boardID,
      title: BoardConfig.title(boardID)
    });

    if (['catalog', 'archive'].includes(g.VIEW) && (urlV = Get.url(g.VIEW, {siteID: '4chan.org', boardID}))) a.href = urlV;

    if ((a.hostname === location.hostname) && (boardID === g.BOARD.ID))
      a.className = 'current';
  }

  a.textContent = /-title/.test(t) || (/-replace/.test(t) && (a.hostname === location.hostname) && (boardID === g.BOARD.ID))
    ? a.title || a.textContent : /-full/.test(t)
    ? (`/${boardID}/`) + (a.title ? ` - ${a.title}` : '')
    : text || boardID;

  if (m = t.match(/-(index|catalog)/)) {
    const urlIC = CatalogLinks[m[1]]({siteID: '4chan.org', boardID});
    if (urlIC) {
      a.dataset.only = m[1];
      a.href = urlIC;
      if (m[1] === 'catalog') $.addClass(a, 'catalog');
    } else {
      return a.firstChild; // Its text node.
    }
  }

  if (Conf['JSON Index'] && indexOptions) {
    a.dataset.indexOptions = indexOptions;
    if (a.hostname === 'boards.4chan.org' && a.pathname.split('/')[2] === '')
      a.href += (a.hash ? '/' : '#') + indexOptions;
  }

  if (/-archive/.test(t)) {
    if (href = Redirect.to('board', {boardID})) a.href = href;
    else return a.firstChild; // Its text node.
  }

  if (/-expired/.test(t)) {
    if (BoardConfig.isArchived(boardID)) a.href = `//boards.4chan.org/${boardID}/archive`;
    else return a.firstChild; // Its text node.
  }

  applyNewTab(a, t);
  return a;
}

function toggleCatalogLinks() {
  $.event('CloseMenu');
  const useCatalog = this.checked;
  $.set('Header catalog links', useCatalog);
  CatalogLinks.set(useCatalog);
  updateCatalogLinks(useCatalog);
}

function updateCatalogLinks(useCatalog) {
  if (catalogLinksToggle) {
    catalogLinksToggle.title = `Turn catalog links ${useCatalog ? 'off' : 'on'}.`;
    $('input', catalogLinksToggle).checked = useCatalog;
  }
  CatalogLinks.setLinks(headerBoardList);
  CatalogLinks.setLinks(bottomBoardList);
}

async function editCustomNav() {
  const { default: Settings } = await import('./Settings');
  Settings.open('Advanced');
  const settings = $.id('fourchanx-settings');
  $('[name=boardnav]', settings).focus();
}

function scrollToNode(root: HTMLElement, down = false, needed = false) {
  if (!root.offsetParent) return; // hidden or fixed
  let x = down ? getBottomOf(root) : getTopOf(root);
  const bottomHeader = !!Conf['Bottom Header'];   // key fixed per #0
  if (Conf['Fixed Header'] && Conf['Header auto-hide on scroll'] && bottomHeader === down) {
    const {height} = headerBar.getBoundingClientRect();
    const isHidden = isBarHidden();
    const inZone = down ? x <= 0 : x >= 0;
    if (inZone && !isHidden) x += height;
    else if (!inZone && isHidden) x -= height;
  }
  if (!needed || x < 0) window.scrollBy(0, down ? -x : x);
}

function getTopOf(root) {
  let {top} = root.getBoundingClientRect();
  if (Conf['Fixed Header'] && !Conf['Bottom Header']) {
    const headRect = scrollMarker.getBoundingClientRect();
    top -= headRect.top + headRect.height;
  }
  return top;
}

function getBottomOf(root) {
  const {clientHeight} = doc;
  let bottom = clientHeight - root.getBoundingClientRect().bottom;
  if (Conf['Fixed Header'] && Conf['Bottom Header']) {
    const headRect = scrollMarker.getBoundingClientRect();
    bottom -= (clientHeight - headRect.bottom) + headRect.height;
  }
  return bottom;
}

function isBarHidden() {
  const {top} = headerBar.getBoundingClientRect();
  return Conf['Bottom Header'] ? top === doc.clientHeight : top < 0;
}

function addHeaderShortcut(id: string, el: HTMLElement, index: number) {
  const shortcut = $.el('span', {
    id: `shortcut-${id}`,
    className: 'shortcut brackets-wrap'
  });
  $.add(shortcut, el);
  shortcut.dataset.index = index.toString();
  for (const item of $$('[data-index]', headerShortcuts)) {
    if (+item.dataset.index > +index) {
      $.before(item, shortcut);
      return;
    }
  }
  $.add(headerShortcuts, shortcut);
}

function onHeaderMenuClick(e) { Header.menu.toggle(e, this, g); }

function onCreateNotification(e) {
  const {type, content, lifetime} = e.detail;
  new Notice(type, content, lifetime);
}

function enableDesktopNotifications() {
  if (!window.Notification || !Conf['Desktop Notifications']) return;
  let notice;
  if (Notification.permission === 'denied') return; // requestPermission doesn't work if status is 'denied', but it'll still work if status is 'default'.
  if (Notification.permission === 'granted') {
    Header.areNotificationsEnabled = true;
    return;
  }

  const el = $.el('span',
    {innerHTML:
      `${meta.name} needs your permission to show desktop notifications. ` +
      `[<a href=\"${E(meta.upstreamFaq)}#why-is-4chan-x-asking-for-permission-to-show-desktop-notifications\" target=\"_blank\">FAQ</a>]` +
      `<br><button>Authorize</button> or <button>Disable</button>`
  });
  const [authorize, disable] = $$('button', el);
  $.on(authorize, 'click', () => Notification.requestPermission((status) => {
    Header.areNotificationsEnabled = status === 'granted';
    if (status === 'default') return;
    notice.close();
  }));
  $.on(disable, 'click', () => {
    $.set('Desktop Notifications', false);
    notice.close();
  });
  notice = new Notice('info', el);
}

const Header = {
  init() {
    $.onExists(doc, 'body', () => {
      if (!PageReady.isThisPageLegit()) return;
      $.add(headerBar, [noticesRoot, scrollMarker]);
      $.prepend(d.body, headerBar);
      $.add(d.body, hoverUI);
      applySetting('Bottom Header', setBarPosition, Conf['Bottom Header']);
    });

    this.menu = new UI.Menu('header');

    const menuButton = $.el('span', {className: 'menu-button'});
    Icon.set(menuButton, 'caretDown', 'Menu');
    $.on(menuButton, 'click', onHeaderMenuClick);

    const subEntries = [];
    for (const [key, label, setter, , options] of BOOLEANS) {
      const el = UI.checkbox(key, label);
      headerInputs[key] = el.firstElementChild;
      $.on(headerInputs[key], 'change', makeToggle(key, setter, options));
      subEntries.push({ el });
    }
    for (const [key, , setter, applyNow] of BOOLEANS) {
      if (applyNow) applySetting(key, setter, Conf[key]);
      $.sync(key, value => applySetting(key, setter, value));
    }

    const editNavLink = $.el('a', {
      textContent: 'Edit custom board navigation',
      href: 'javascript:;'
    });
    $.on(editNavLink, 'click', editCustomNav);
    subEntries.push({el: editNavLink});

    if (Conf['Catalog Links']) {
      catalogLinksToggle = UI.checkbox('Header catalog links', 'Catalog Links');
      catalogLinksToggle.id = 'toggleCatalog';
      $.on($('input', catalogLinksToggle), 'change', toggleCatalogLinks);
      $.sync('Header catalog links', updateCatalogLinks);
      subEntries.push({el: catalogLinksToggle});
    }

    addHeaderShortcut('menu', menuButton, 900);

    this.menu.addEntry({
      el: $.el('span', {textContent: 'Header'}),
      order: 107,
      subEntries
    });

    $.on(d, 'CreateNotification', onCreateNotification);

    setBoardList();

    $.onExists(doc, `${g.SITE.selectors.boardList} + *`, generateFullBoardList);

    PageReady.ready(() => {
      let footer = $.id('boardNavDesktopFoot');
      if ((g.SITE.software === 'yotsuba') && !footer) {
        const absbot = $.id('absbot');
        if (!absbot) return;
        footer = $.id('boardNavDesktop').cloneNode(true);
        footer.id = 'boardNavDesktopFoot';
        $('#navtopright',        footer).id = 'navbotright';
        $('#settingsWindowLink', footer).id = 'settingsWindowLinkBot';
        $.before(absbot, footer);
        $.global('stubCloneTopNav');
      }
      if (bottomBoardList = $(g.SITE.selectors.boardListBottom)) markCurrentBoard(bottomBoardList);
    });

    const isCatalog = g.VIEW === 'catalog';
    if ((g.SITE.software === 'yotsuba') && (isCatalog || !Conf['Disable Native Extension'])) {
      const cs = $.el('a', {href: 'javascript:;'});
      cs.title = (cs.textContent = `${isCatalog ? 'Catalog' : '4chan'} Settings`);
      if (isCatalog) Icon.set(cs, 'bookOpen', 'Catalog Settings');
      else cs.className = 'native-settings';
      addHeaderShortcut('native', cs, 810);
      $.on(cs, 'click', () => $.id('settingsWindowLink').click());
    }

    enableDesktopNotifications();
  },

  bar: headerBar,
  hover: hoverUI,
  areNotificationsEnabled: false,
  scrollTo: scrollToNode,
  scrollToIfNeeded(root, down) { scrollToNode(root, down, true); },
  getTopOf,
  getBottomOf,
  isNodeVisible(node) {
    if (d.hidden || !doc.contains(node)) return false;
    const {height} = node.getBoundingClientRect();
    return ((getTopOf(node) + height) >= 0) && ((getBottomOf(node) + height) >= 0);
  },
  addShortcut: addHeaderShortcut,
  generateBoardList,
  toggleBoardList,
  toggleBarVisibility: makeToggle('Header auto-hide', setBarVisibility, BAR_VISIBILITY_OPTIONS),
};
export default Header;
