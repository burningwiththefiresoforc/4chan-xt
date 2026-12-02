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

const BOOLEANS = [
  ['Fixed Header',               'Fixed Header',                'barFixedToggler',     'setBarFixed',          'toggleBarFixed',          true],
  ['Header auto-hide',           'Auto-hide header',            'headerToggler',       'setBarVisibility',     'toggleBarVisibility',     true],
  ['Header auto-hide on scroll', 'Auto-hide header on scroll',  'scrollHeaderToggler', 'setHideBarOnScroll',   'toggleHideBarOnScroll',   true],
  ['Bottom Header',              'Bottom header',               'barPositionToggler',  'setBarPosition',       'toggleBarPosition',       false],
  ['Centered links',             'Centered links',              'linkJustifyToggler',  'setLinkJustify',       'toggleLinkJustify',       true],
  ['Bottom Board List',          'Hide bottom board list',      'footerToggler',       'setFooterVisibility',  'toggleFooterVisibility',  true],
  ['Shortcut Icons',             'Shortcut Icons',              'shortcutToggler',     'setShortcutIcons',     'toggleShortcutIcons',     true],
  ['Custom Board Navigation',    'Custom board navigation',     'customNavToggler',    'setCustomNav',         'toggleCustomNav',         false],
] as const;

const setConf = (key: string, value: any) => { Conf[key] = value; $.set(key, value); };

const makeToggle = (key: string, setter: (v: boolean) => void, { closeMenu = true, message }: { closeMenu?: boolean, message?: (v: boolean) => string } = {}) =>
  function (this: HTMLElement) {
    if (closeMenu) $.event('CloseMenu');
    const value = this.nodeName === 'INPUT' ? (this as HTMLInputElement).checked : !Conf[key];
    setter(value);
    setConf(key, value);
    if (message) new Notice('info', message(value), 2);
  };

var Header = {
  init() {
    $.onExists(doc, 'body', () => {
      if (!PageReady.isThisPageLegit()) return;
      $.add(this.bar, [noticesRoot, this.toggle]);
      $.prepend(d.body, this.bar);
      $.add(d.body, Header.hover);
      this.setBarPosition(Conf['Bottom Header']);
    });

    this.menu = new UI.Menu('header');

    const menuButton = $.el('span', {className: 'menu-button'});
    Icon.set(menuButton, 'caretDown', 'Menu');
    $.on(menuButton,    'click', this.menuToggle);

    const subEntries = [];
    for (const [key, label, field, setter, handler] of BOOLEANS) {
      const el = UI.checkbox(key, label);
      this[field] = el.firstElementChild;
      $.on(this[field], 'change', this[handler]);
      subEntries.push({ el });
    }
    for (const [key, , , setter, , applyNow] of BOOLEANS) {
      if (applyNow) this[setter](Conf[key]);
      $.sync(key, this[setter]);
    }

    const editCustomNav = $.el('a', {
      textContent: 'Edit custom board navigation',
      href: 'javascript:;'
    });
    $.on(editCustomNav, 'click', this.editCustomNav);

    let catalogLinksToggler;
    if (Conf['Catalog Links']) {
      catalogLinksToggler = UI.checkbox('Header catalog links', 'Catalog Links');
      catalogLinksToggler.id = 'toggleCatalog';
      this.catalogLinksToggler = catalogLinksToggler;
      $.on($('input', catalogLinksToggler), 'change', this.toggleCatalogLinks);
      $.sync('Header catalog links', this.updateCatalogLinks);
    }

    this.addShortcut('menu', menuButton, 900);

    this.menu.addEntry({
      el: $.el('span', {textContent: 'Header'}),
      order: 107,
      subEntries: [...subEntries, {el: editCustomNav}, ...(catalogLinksToggler ? [{el: catalogLinksToggler}] : [])],
    });

    $.on(d, 'CreateNotification', this.createNotification);

    this.setBoardList();

    $.onExists(doc, `${g.SITE.selectors.boardList} + *`, Header.generateFullBoardList);

    PageReady.ready(() => {
      let footer = $.id('boardNavDesktopFoot');
      if ((g.SITE.software === 'yotsuba') && !footer) {
        let absbot = $.id('absbot');
        if (!absbot) return;
        footer = $.id('boardNavDesktop').cloneNode(true);
        footer.id = 'boardNavDesktopFoot';
        $('#navtopright',        footer).id = 'navbotright';
        $('#settingsWindowLink', footer).id = 'settingsWindowLinkBot';
        $.before(absbot, footer);
        $.global('stubCloneTopNav');
      }
      if (Header.bottomBoardList = $(g.SITE.selectors.boardListBottom)) {
        for (var a of $$('a', Header.bottomBoardList)) {
          if ((a.hostname === location.hostname) && (a.pathname.split('/')[1] === g.BOARD.ID)) a.className = 'current';
        }
        CatalogLinks.setLinks(Header.bottomBoardList);
      }
    });

    if ((g.SITE.software === 'yotsuba') && ((g.VIEW === 'catalog') || !Conf['Disable Native Extension'])) {
      const cs = $.el('a', {href: 'javascript:;'});
      if (g.VIEW === 'catalog') {
        cs.title = (cs.textContent = 'Catalog Settings');
        Icon.set(cs, 'bookOpen', 'Catalog Settings');
        this.addShortcut('native', cs, 810);
      } else {
        cs.title = (cs.textContent = '4chan Settings');
        cs.className = 'native-settings';
        this.addShortcut('native', cs, 810);
      }
      $.on(cs, 'click', () => $.id('settingsWindowLink').click());
    }

    this.enableDesktopNotifications();
  },

  bar: $.el('div', {id: 'header-bar'}),
  shortcuts: $.el('span', {id: 'shortcuts'}),
  hover: $.el('div', {id: 'hoverUI'}),
  toggle: $.el('div', {id: 'scroll-marker'}),

  setBoardList() {
    let boardList = $.el('span', {id: 'board-list'});
    Header.boardList = boardList;
    $.extend(boardList, {innerHTML: "<span id=\"custom-board-list\"></span><span id=\"full-board-list\" hidden><span class=\"hide-board-list-container brackets-wrap\"><a href=\"javascript:;\" class=\"hide-board-list-button\">&nbsp;-&nbsp;</a></span> <span class=\"boardList\"></span></span>"});

    const btn = $('.hide-board-list-button', boardList);
    $.on(btn, 'click', Header.toggleBoardList);

    $.prepend(Header.bar, [Header.boardList, Header.shortcuts]);

    Header.setCustomNav(Conf['Custom Board Navigation']);
    Header.generateBoardList(Conf.boardnav);

    $.sync('boardnav', Header.generateBoardList);
  },

  generateFullBoardList() {
    let nodes;
    if (g.SITE.transformBoardList) {
      nodes = g.SITE.transformBoardList();
    } else {
      nodes = [...$(g.SITE.selectors.boardList).cloneNode(true).childNodes];
    }
    const fullBoardList = $('.boardList', Header.boardList);
    $.add(fullBoardList, nodes);
    for (var a of $$('a', fullBoardList)) {
      if ((a.hostname === location.hostname) && (a.pathname.split('/')[1] === g.BOARD.ID)) a.className = 'current';
    }
    CatalogLinks.setLinks(fullBoardList);
  },

  generateBoardList(boardnav: string) {
    const list = $('#custom-board-list', Header.boardList);
    $.rmAll(list);
    if (!boardnav) return;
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
        const segmentNodes = (segment.match(re) || []).map((t) => Header.mapCustomNavigation(t));
        segmentNodes.forEach(node => currentContainer.appendChild(node));
      }
    });
    CatalogLinks.setLinks(list);
  },

  mapCustomNavigation(t) {
    let a, href, m, url, urlV;
    if (/^[^\w@]/.test(t)) return $.tn(t);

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
      $.on(a, 'click', Header.toggleBoardList);
      return a;
    }

    if (/^external/.test(t)) {
      a = $.el('a', {
        href: url || 'javascript:;',
        textContent: text || '+',
        className: 'external'
      });
      if (/-nt/.test(t)) {
        a.target = '_blank';
        a.rel = 'noopener';
      }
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
        if (/-nt/.test(t)) {
          a.target = '_blank';
          a.rel = 'noopener';
        }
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

      if ((a.hostname === location.hostname) && (boardID === g.BOARD.ID)) {
        a.className = 'current';
      }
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
      if (a.hostname === 'boards.4chan.org' && a.pathname.split('/')[2] === '') {
        a.href += (a.hash ? '/' : '#') + indexOptions;
      }
    }

    if (/-archive/.test(t)) {
      if (href = Redirect.to('board', {boardID})) {
        a.href = href;
      } else {
        return a.firstChild; // Its text node.
      }
    }

    if (/-expired/.test(t)) {
      if (BoardConfig.isArchived(boardID)) {
        a.href = `//boards.4chan.org/${boardID}/archive`;
      } else {
        return a.firstChild; // Its text node.
      }
    }

    if (/-nt/.test(t)) {
      a.target = '_blank';
      a.rel = 'noopener';
    }

    return a;
  },

  toggleCatalogLinks() {
    $.event('CloseMenu');
    const useCatalog = this.checked;
    $.set('Header catalog links', useCatalog);
    CatalogLinks.set(useCatalog);
    Header.updateCatalogLinks(useCatalog);
  },

  updateCatalogLinks(useCatalog) {
    if (Header.catalogLinksToggler) {
      Header.catalogLinksToggler.title = `Turn catalog links ${useCatalog ? 'off' : 'on'}.`;
      $('input', Header.catalogLinksToggler).checked = useCatalog;
    }
    CatalogLinks.setLinks(Header.boardList);
    CatalogLinks.setLinks(Header.bottomBoardList);
  },

  applyToggle(condition, ...targets) {
    for (const [el, ...classes] of targets) {
      condition ? $.addClass(el, ...classes) : $.rmClass(el, ...classes);
    }
  },

  setShortcutIcons(show) {
    Header.shortcutToggler.checked = show;
    Header.applyToggle(show, [doc, 'shortcut-icons']);
  },

  setBarFixed(fixed) {
    Header.barFixedToggler.checked = fixed;
    Header.applyToggle(fixed, [doc, 'fixed'], [Header.bar, 'dialog']);
  },

  setLinkJustify(centered) {
    Header.linkJustifyToggler.checked = centered;
    Header.applyToggle(centered, [doc, 'centered-links']);
  },

  hideBarOnScroll() {
    const offsetY = window.scrollY;
    Header.applyToggle(offsetY > (Header.previousOffset || 0), [Header.bar, 'autohide', 'scroll']);
    return Header.previousOffset = offsetY;
  },

  toggleBarFixed:         makeToggle('Fixed Header',               v => Header.setBarFixed(v)),
  toggleShortcutIcons:    makeToggle('Shortcut Icons',             v => Header.setShortcutIcons(v)),
  toggleLinkJustify:      makeToggle('Centered links',             v => Header.setLinkJustify(v)),
  toggleBarPosition:      makeToggle('Bottom Header',              v => Header.setBarPosition(v)),
  toggleHideBarOnScroll:  makeToggle('Header auto-hide on scroll', v => Header.setHideBarOnScroll(v), { closeMenu: false }),
  toggleCustomNav:        makeToggle('Custom Board Navigation',    v => Header.setCustomNav(v),        { closeMenu: false }),
  toggleBarVisibility:    makeToggle('Header auto-hide',           v => Header.setBarVisibility(v), {
    message: hide => `The header bar will ${hide ? 'automatically hide itself.' : 'remain visible.'}`,
  }),
  toggleFooterVisibility: makeToggle('Bottom Board List',          v => Header.setFooterVisibility(v), {
    message: hide => hide ? 'The bottom navigation will now be hidden.' : 'The bottom navigation will remain visible.',
  }),

  toggleBoardList() {
    const {bar}  = Header;
    const custom = $('#custom-board-list', bar);
    const full   = $('#full-board-list',   bar);
    const showBoardList = !full.hidden;
    custom.hidden = !showBoardList;
    full.hidden   =  showBoardList;
  },

  setHideBarOnScroll(hide) {
    Header.scrollHeaderToggler.checked = hide;
    if (hide) {
      $.on(window, 'scroll', Header.hideBarOnScroll);
      return;
    }
    $.off(window, 'scroll', Header.hideBarOnScroll);
    $.rmClass(Header.bar, 'scroll');
    Header.bar.classList.toggle('autohide', Conf['Header auto-hide']);
  },

  setBarPosition(bottom) {
    if (Header.barPositionToggler) Header.barPositionToggler.checked = bottom;
    $.event('CloseMenu');
    const args = bottom ? [
      'bottom-header',
      'top-header',
      'after'
    ] : [
      'top-header',
      'bottom-header',
      'add'
    ];

    $.addClass(doc, args[0]);
    $.rmClass(doc, args[1]);
    return $[args[2]](Header.bar, noticesRoot);
  },

  setBarVisibility(hide) {
    Header.headerToggler.checked = hide;
    $.event('CloseMenu');
    Header.applyToggle(hide, [Header.bar, 'autohide'], [doc, 'autohide']);
  },

  setFooterVisibility(hide) {
    Header.footerToggler.checked = hide;
    doc.classList.toggle('hide-bottom-board-list', hide);
  },


  setCustomNav(show) {
    Header.customNavToggler.checked = show;
    const cust = $('#custom-board-list', Header.bar);
    const full = $('#full-board-list',   Header.bar);
    const btn = $('.hide-board-list-container', full);
    return [cust.hidden, full.hidden, btn.hidden] = show
      ? [false, true, false] : [true, false, true];
  },

  async editCustomNav() {
    const { default: Settings } = await import('./Settings');
    Settings.open('Advanced');
    const settings = $.id('fourchanx-settings');
    $('[name=boardnav]', settings).focus();
  },

  scrollTo(root: HTMLElement, down = false, needed = false) {
    let height, x;
    if (!root.offsetParent) return; // hidden or fixed
    if (down) {
      x = Header.getBottomOf(root);
      if (Conf['Fixed Header'] && Conf['Header auto-hide on scroll'] && Conf['Bottom Header']) {
        ({height} = Header.bar.getBoundingClientRect());
        const isHidden = Header.isHidden();
        if (x <= 0 && !isHidden) x += height;
        else if (x > 0 && isHidden) x -= height;
      }
      if (!needed || (x < 0)) return window.scrollBy(0, -x);
    } else {
      x = Header.getTopOf(root);
      if (Conf['Fixed Header'] && Conf['Header auto-hide on scroll'] && !Conf['Bottom Header']) {
        ({height} = Header.bar.getBoundingClientRect());
        const isHidden = Header.isHidden();
        if (x >= 0 && !isHidden) x += height;
        else if (x < 0 && isHidden) x -= height;
      }
      if (!needed || (x < 0)) return window.scrollBy(0,  x);
    }
  },

  scrollToIfNeeded(root, down) { Header.scrollTo(root, down, true); },

  getTopOf(root) {
    let {top} = root.getBoundingClientRect();
    if (Conf['Fixed Header'] && !Conf['Bottom Header']) {
      const headRect = Header.toggle.getBoundingClientRect();
      top -= headRect.top + headRect.height;
    }
    return top;
  },

  getBottomOf(root) {
    const {clientHeight} = doc;
    let bottom = clientHeight - root.getBoundingClientRect().bottom;
    if (Conf['Fixed Header'] && Conf['Bottom Header']) {
      const headRect = Header.toggle.getBoundingClientRect();
      bottom  -= (clientHeight - headRect.bottom) + headRect.height;
    }
    return bottom;
  },

  isNodeVisible(node) {
    if (d.hidden || !doc.contains(node)) return false;
    const {height} = node.getBoundingClientRect();
    return ((Header.getTopOf(node) + height) >= 0) && ((Header.getBottomOf(node) + height) >= 0);
  },

  isHidden() {
    const {top} = Header.bar.getBoundingClientRect();
    return Conf['Bottom Header'] ? top === doc.clientHeight : top < 0;
  },

  addShortcut(id: string, el: HTMLElement, index: number) {
    const shortcut = $.el('span', {
      id: `shortcut-${id}`,
      className: 'shortcut brackets-wrap'
    });
    $.add(shortcut, el);
    shortcut.dataset.index = index.toString();
    for (var item of $$('[data-index]', Header.shortcuts)) {
      if (+item.dataset.index > +index) {
        $.before(item, shortcut);
        return;
      }
    }
    $.add(Header.shortcuts, shortcut);
  },

  rmShortcut(el) { $.rm(el.parentElement); },

  menuToggle(e) { Header.menu.toggle(e, this, g); },

  createNotification(e) {
    const {type, content, lifetime} = e.detail;
    let notice = new Notice(type, content, lifetime);
    return notice;
  },

  areNotificationsEnabled: false,
  enableDesktopNotifications() {
    let notice;
    if (!window.Notification || !Conf['Desktop Notifications']) return;
    switch (Notification.permission) {
      case 'granted':
        Header.areNotificationsEnabled = true;
        return;
      case 'denied': return; // requestPermission doesn't work if status is 'denied', but it'll still work if status is 'default'.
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
    return notice = new Notice('info', el);
  }
};
export default Header;
