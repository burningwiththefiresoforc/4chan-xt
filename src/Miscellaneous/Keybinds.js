import Notice from "../classes/Notice";
import Config from "../config/Config";
import Filter from "../Filtering/Filter";
import ThreadHiding from "../Filtering/ThreadHiding";
import BoardConfig from "../General/BoardConfig";
import Get from "../General/Get";
import Header from "../General/Header";
import Index from "../General/Index";
import { indexEnabled } from "../platform/helpers";
import Settings from "../General/Settings";
import { Conf, d, g } from "../globals/globals";
import FappeTyme from "../Images/FappeTyme";
import Gallery from "../Images/Gallery";
import ImageExpand from "../Images/ImageExpand";
import Embedding from "../Linkification/Embedding";
import ThreadUpdater from "../Monitoring/ThreadUpdater";
import ThreadWatcher from "../Monitoring/ThreadWatcher";
import UnreadIndex from "../Monitoring/UnreadIndex";
import $ from "../platform/$";
import $$ from "../platform/$$";
import QR from "../Posting/QR";
import QuoteThreading from "../Quotelinks/QuoteThreading";
import QuoteYou from "../Quotelinks/QuoteYou";
import CatalogLinks from "./CatalogLinks";
import ExpandThread from "./ExpandThread";
import Nav from "./Nav";
import { indexEnabledOn } from "../site/IndexEnabled";


/*
 * decaffeinate suggestions:
 * DS102: Remove unnecessary code created because of implicit returns
 * DS205: Consider reworking code to avoid use of IIFEs
 * DS207: Consider shorter variations of null checks
 * Full docs: https://github.com/decaffeinate/decaffeinate/blob/main/docs/suggestions.md
 */

const KEYS = {
  8: '', // return
  13: 'Enter',
  27: 'Esc',
  32: 'Space',
  37: 'Left',
  38: 'Up',
  39: 'Right',
  40: 'Down',
  59: 'Semicolon',
  186: 'Semicolon',
  188: 'Comma',
  190: 'Period',
  191: 'Slash'
};

var Keybinds = {
  init() {
    if (!Conf.Keybinds) return;

    for (var hotkey in Config.hotkeys) $.sync(hotkey, Keybinds.sync);

    var init = () => {
      $.off(d, '4chanXInitFinished', init);
      $.on(d, 'keydown', Keybinds.keydown);
      for (var node of $$('[accesskey]')) node.removeAttribute('accesskey');
    };
    $.on(d, '4chanXInitFinished', init);
  },

  sync(key, hotkey) { Conf[hotkey] = key; },

  keydown(e) {
    let thread, threadRoot, catalog, post;
    const key = Keybinds.keyCode(e);
    if (!key) return;
    const tag = {
      [Conf['Spoiler tags']]: 'spoiler',
      [Conf['Code tags']]: 'code',
      [Conf['Eqn tags']]: 'eqn',
      [Conf['Math tags']]: 'math',
      [Conf['SJIS tags']]: 'sjis'
    }[key];
    const mode = {
      [Conf['Paged mode']]: 'paged',
      [Conf['Infinite scrolling mode']]: 'infinite',
      [Conf['All pages mode']]: 'all-pages'
    }[key];
    const dir = {
      [Conf['Next reply']]: 1,
      [Conf['Previous reply']]: -1,
      [Conf['Deselect reply']]: 0
    }[key];
    const {target} = e;
    if (['INPUT', 'TEXTAREA'].includes(target.nodeName)) {
      if (!/(Esc|Alt|Ctrl|Meta|Shift\+\w{2,})/.test(key) || /^Alt\+(\d|Up|Down|Left|Right)$/.test(key)) return;
    }
    if (['index', 'thread'].includes(g.VIEW)) {
      threadRoot = Nav.getThread();
      thread = Get.threadFromRoot(threadRoot);
    }
    let hasAction = false;
    // Runs fn if key is bound to name. Returns true on a match, so || acts as else-if.
    const on = (name, fn) => {
      if (key !== Conf[name]) return false;
      fn();
      return hasAction = true;
    };

    // QR & Options
    if (QR.postingIsEnabled) {
      on('Open empty QR', () => Keybinds.qr()) ||
      on('Post from URL', () => QR.handleUrl('')) ||
      on('Add new post', () => QR.addPost()) ||
      (threadRoot && on('Open QR', () => Keybinds.qr(threadRoot)));
    }
    if (Conf['Custom Board Navigation']) on('Toggle board list', () => Header.toggleBoardList());
    on('Toggle header', () => Header.toggleBarVisibility());
    on('Open settings', () => Settings.open());
    on('Close', () => Keybinds.close());
    if (target.nodeName === 'TEXTAREA' && tag) {
      Keybinds.tags(tag, target);
      hasAction = true;
    }
    if (QR.nodes && !QR.nodes.el.hidden) {
      on('Toggle sage', () => Keybinds.sage());

      if (key === Conf['Toggle Cooldown'] && $.hasClass(QR.nodes.fileSubmit, 'custom-cooldown'))
        on('Toggle Cooldown', () => QR.toggleCustomCooldown());

      if (key === Conf['Submit QR'] && !QR.status()) on('Submit QR', () => QR.submit());
    }

    // Index/Thread related
    if (['index', 'thread'].includes(g.VIEW)) {
      on('Update', () => {
        if (g.VIEW === 'thread') {
          if (ThreadUpdater.enabled) ThreadUpdater.update();
        } else if (indexEnabled) Index.update();
      });
    }
    if (ThreadWatcher.enabled) {
      if (thread) on('Watch', () => ThreadWatcher.toggle(thread));
      on('Update thread watcher', () => ThreadWatcher.buttonFetchAll());
      on('Toggle thread watcher', () => ThreadWatcher.toggleWatcher());
    }
    if (QuoteThreading.ready) on('Toggle threading', () => QuoteThreading.toggleThreading());

    // Images
    if (ImageExpand.enabled) {
      if (key === Conf['Expand image'] && threadRoot) {
        post = Get.postFromNode(Keybinds.post(threadRoot));
        if (post.file) on('Expand image', () => ImageExpand.toggle(post));
      }
      on('Expand images', () => ImageExpand.cb.toggleAll());
    }
    if (Gallery.enabled) on('Open Gallery', () => Gallery.cb.toggle());
    if (FappeTyme.nodes?.fappe) on('fappeTyme', () => FappeTyme.toggle('fappe'));
    if (FappeTyme.nodes?.werk) on('werkTyme', () => FappeTyme.toggle('werk'));

    // Board Navigation
    on('Front page', () => indexEnabled ? Index.userPageNav(1) : location.href = `/${g.BOARD}/`);
    on('Open front page', () => $.open(`${location.origin}/${g.BOARD}/`));
    if (g.VIEW === 'index') {
      const page = key === Conf['Next page'] ? 'next' : key === Conf['Previous page'] ? 'prev' : null;
      if (page) {
        if (indexEnabled) {
          if (!['paged', 'infinite'].includes(Conf['Index Mode'])) return;
          $(`.${page} button`, Index.pagelist).click();
        } else {
          $(g.SITE.selectors.nav[page])?.click();
        }
        hasAction = true;
      }
      if (key === Conf['Search form']) {
        const searchInput = indexEnabled
          ? Index.searchInput : g.SITE.selectors.searchBox
          ? $(g.SITE.selectors.searchBox) : undefined;
        if (searchInput) {
          Header.scrollToIfNeeded(searchInput);
          searchInput.focus();
          hasAction = true;
        }
      }
      if (thread && UnreadIndex.enabled) on('Mark thread read', () => UnreadIndex.markRead.call(threadRoot));
    }

    if (mode && indexEnabledOn(g.BOARD))
      location.href = g.VIEW === 'index' ? `#${mode}` : `/${g.BOARD}/#${mode}`;

    if (key === Conf['Open catalog'] && (catalog = CatalogLinks.catalog())) location.href = catalog;
    if (indexEnabled) on('Cycle sort type', () => Index.cycleSortType());

    // Thread Navigation
    if (threadRoot) {
      if (g.VIEW === 'index') {
        on('Next thread', () => Nav.scroll(+1)) ||
        on('Previous thread', () => Nav.scroll(-1)) ||
        on('Expand thread', () => {
          ExpandThread.toggle(thread);
          // Keep thread from moving off screen when contracted.
          Header.scrollTo(threadRoot);
        }) ||
        on('Open thread', () => Keybinds.open(thread)) ||
        on('Open thread tab', () => Keybinds.open(thread, true));
      }
      // Reply Navigation
      if (dir !== undefined) {
        Keybinds.hl(dir, threadRoot);
        hasAction = true;
      }
      on('Quick Filter MD5', () => {
        post = Keybinds.post(threadRoot);
        Keybinds.hl(+1, threadRoot);
        Filter.quickFilterMD5.call(post, e);
      });
      if (QuoteYou.db) {
        on('Previous Post Quoting You', () => QuoteYou.cb.seek('preceding'));
        on('Next Post Quoting You', () => QuoteYou.cb.seek('following'));
      }
    }
    if (thread && ThreadHiding.db) {
      on('Hide', () => {
        Header.scrollTo(threadRoot);
        ThreadHiding.toggle(thread);
      });
    }
    if (hasAction) {
      e.preventDefault();
      e.stopPropagation();
    }
  },

  close() {
    const notifications = $$('.notification');
    if (Settings.dialog) {
      Settings.close();
    } else if (notifications.length) {
      for (const notification of notifications) $('.close', notification).click();
    } else if (QR.nodes?.preview) {
      QR.closePreview();
    } else if (QR.nodes && !(QR.nodes.el.hidden || window.getComputedStyle(QR.nodes.form).display === 'none')) {
      Conf['Persistent QR'] ? QR.hide() : QR.close();
    } else if (ReportLink.dialog) {
      ReportLink.close();
    } else if (Embedding.lastEmbed) {
      Embedding.closeFloat();
    }
  },

  keyCode(e) {
    function keyName(kc) {
      if (kc in KEYS) return KEYS[kc];
      if ((48 <= kc && kc <= 57) || (65 <= kc && kc <= 90)) return String.fromCharCode(kc).toLowerCase(); // 0-9, A-Z
      if (96 <= kc && kc <= 105) return String.fromCharCode(kc - 48); // numpad 0-9
      return null;
    }

    let key = keyName(e.keyCode);
    if (key) {
      if (e.altKey) key = 'Alt+' + key;
      if (e.ctrlKey) key = 'Ctrl+' + key;
      if (e.metaKey) key = 'Meta+' + key;
      if (e.shiftKey) key = 'Shift+' + key;
    }
    return key;
  },

  post(thread) {
    const s = g.SITE.selectors;
    return $(`${s.postContainer}${s.highlightable.reply}.${g.SITE.classes.highlight}`, thread)
      || $(`${g.SITE.isOPContainerThread ? s.thread : s.postContainer}${s.highlightable.op}`, thread);
  },

  qr(thread) {
    QR.open();
    if (thread) QR.quote.call(Keybinds.post(thread));
    QR.nodes.com.focus();
  },

  tags(tag, ta) {
    BoardConfig.ready(() => {
      const {config} = g.BOARD;
      const TAGS = {
        spoiler: 'spoilers',
        code: 'code_tags',
        math: 'math_tags',
        eqn: 'math_tags',
        sjis: 'sjis_tags'
      };
      const supported = !!config[TAGS[tag]];
      if (!supported) new Notice('warning', `[${tag}] tags are not supported on /${g.BOARD}/.`, 20);
    });

    const {value} = ta;
    const selStart = ta.selectionStart;
    const selEnd   = ta.selectionEnd;

    ta.value =
      value.slice(0, selStart) +
      `[${tag}]` + value.slice(selStart, selEnd) + `[/${tag}]` +
      value.slice(selEnd);

    // Move the caret to the end of the selection.
    const range = `[${tag}]`.length + selEnd;
    ta.setSelectionRange(range, range);

    // Fire the 'input' event
    $.event('input', null, ta);
  },

  sage: () => QR.nodes.email.value = /sage/i.test(QR.nodes.email.value) ? "" : "sage",

  open(thread, tab) {
    if (g.VIEW !== 'index') return;
    const url = Get.url('thread', thread);
    tab ? $.open(url) : location.href = url;
  },

  hl(delta, thread) {
    const replySelector = `${g.SITE.selectors.postContainer}${g.SITE.selectors.highlightable.reply}`;
    const {highlight} = g.SITE.classes;

    const postEl = $(`${replySelector}.${highlight}`, thread);

    if (!delta) {
      if (postEl) $.rmClass(postEl, highlight);
      return;
    }

    if (postEl) {
      const {height} = postEl.getBoundingClientRect();
      if ((Header.getTopOf(postEl) >= -height) && (Header.getBottomOf(postEl) >= -height)) { // We're at least partially visible
        const {root} = Get.postFromNode(postEl).nodes;
        const axis = delta === +1 ? 'following' : 'preceding';
        let next = $.x(`${axis}-sibling::${g.SITE.xpath.replyContainer}[not(@hidden) and not(child::div[@class='stub'])][1]`, root);
        if (!next) return;
        if (!next.matches(replySelector)) next = $(replySelector, next);
        Header.scrollToIfNeeded(next, delta === +1);
        $.addClass(next, highlight);
        $.rmClass(postEl, highlight);
        return;
      }
      $.rmClass(postEl, highlight);
    }

    const replies = $$(replySelector, thread);
    if (delta === -1) replies.reverse();
    for (var reply of replies) {
      if (((delta === +1) && (Header.getTopOf(reply) > 0)) || ((delta === -1) && (Header.getBottomOf(reply) > 0))) {
        $.addClass(reply, highlight);
        return;
      }
    }
  }
};
export default Keybinds;
