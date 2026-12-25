import Callbacks from "../classes/Callbacks";
import DataBoard from "../classes/DataBoard";
import Thread from "../classes/Thread";
import Index from "../General/Index";
import UI from "../General/UI";
import { g, Conf, d, doc } from "../globals/globals";
import PageReady from "../main/PageReady";
import Menu from "../Menu/Menu";
import $ from "../platform/$";
import $$ from "../platform/$$";
import { dict } from "../platform/helpers";
import Icon from '../Icons/icon';

/*
 * decaffeinate suggestions:
 * DS102: Remove unnecessary code created because of implicit returns
 * Full docs: https://github.com/decaffeinate/decaffeinate/blob/main/docs/suggestions.md
 */
let catalogHidden, menuThread;

function catalogSet(board) {
  if (!$.hasStorage || (g.SITE.software !== 'yotsuba')) return;
  const hiddenThreads = ThreadHiding.db.get({
    boardID: board.ID,
    defaultValue: dict()
  });
  for (var threadID in hiddenThreads) hiddenThreads[threadID] = true;
  return localStorage.setItem(`4chan-hide-t-${board}`, JSON.stringify(hiddenThreads));
}

const readCatalog = () => JSON.parse(localStorage.getItem(`4chan-hide-t-${g.BOARD}`)) || {};

function catalogWatch() {
  if (!$.hasStorage || (g.SITE.software !== 'yotsuba')) return;
  catalogHidden = readCatalog();
  return PageReady.ready(() => // 4chan's catalog sets the style to "display: none;" when hiding or unhiding a thread.
  new MutationObserver(catalogSave).observe($.id('threads'), {
    attributes: true,
    subtree: true,
    attributeFilter: ['style']
  }));
}

function catalogSave() {
  let threadID;
  const current = readCatalog();
  for (threadID in current) {
    if (!$.hasOwn(catalogHidden, threadID)) {
      ThreadHiding.db.set({
        boardID: g.BOARD.ID,
        threadID,
        val: {makeStub: Conf.Stubs}});
    }
  }
  for (threadID in catalogHidden) {
    if (!$.hasOwn(current, threadID)) {
      ThreadHiding.db.delete({
        boardID: g.BOARD.ID,
        threadID
      });
    }
  }
  return catalogHidden = current;
}

function onIndexRefresh() {
  return g.BOARD.threads.forEach((thread) => {
    const {root} = thread.nodes;
    if (thread.isHidden && thread.stub && !root.contains(thread.stub)) addStub(thread, root);
  });
}

function menuHide() {
  if (menuThread.isHighlighted && Conf['Always Show Highlighted Threads']) return;
  const makeStub = $('input', this.parentNode).checked;
  ThreadHiding.hide(menuThread, makeStub, 'Hidden manually');
  ThreadHiding.saveHiddenState(menuThread, makeStub);
  $.event('CloseMenu');
}

function menuShow() {
  ThreadHiding.show(menuThread);
  ThreadHiding.saveHiddenState(menuThread);
  $.event('CloseMenu');
}

function menuHideStub() {
  ThreadHiding.show(menuThread);
  ThreadHiding.hide(menuThread, false);
  ThreadHiding.saveHiddenState(menuThread, false);
  $.event('CloseMenu');
}

function makeButton(thread, type) {
  const span = $.el('span', {className: 'stub-icon'});
  const a = $.el('a', {
    className: `${type}-post-button ${type}-thread-button`,
    href:      'javascript:;'
  });
  Icon.set(span, type === 'hide' ? 'squareMinus' : 'squarePlus');
  $.add(a, span);
  a.dataset.fullID = thread.fullID;
  $.on(a, 'click', ThreadHiding.toggle);
  return a;
}

function addStub(thread, root, reason) {
  let summary, threadDivider;
  let numReplies = $$(g.SITE.selectors.replyOriginal, root).length;
  if (summary = $(g.SITE.selectors.summary, root)) numReplies += +summary.textContent.match(/\d+/);

  const a = makeButton(thread, 'show');
  const { nameBlock, subject } = thread.OP.info;

  if (subject)
    $.add(a, $.el('span', {
      className: 'stub-subject',
      textContent: subject
    }))

  $.add(a, $.el('span', {
    className: 'stub-name',
    textContent: nameBlock
  }))
  $.add(a, $.el('span', {
    className: 'stub-replies',
    textContent: `(${numReplies} repl${numReplies === 1 ? 'y' : 'ies'})`
  }))

  let reasons = thread.OP.filterResults?.reasons || [];
  if (reason) reasons = [...reasons, reason];

  if (Conf['Filter Reason'] && reasons.length) {
    const reasonsSpan = $.el('span', { className: 'stub-reasons' });
    $.add(reasonsSpan, reasons.map(re => $.el('span', { className: 'stub-reason', textContent: re })));
    a.appendChild(reasonsSpan);
  }

  thread.stub = $.el('div', {className: 'stub'});

  $.add(thread.stub, Conf.Menu ? [a, Menu.makeButton(thread.OP)] : a);
  if (!Conf['Filter Reason'] && reasons) thread.stub.title = reasons.join(' & ');
  $.prepend(root, thread.stub);

  // Prevent hiding of thread divider on sites that put it inside the thread
  if (threadDivider = $(g.SITE.selectors.threadDivider, root)) {
    $.addClass(threadDivider, 'threadDivider');
  }
}

var ThreadHiding = {
  init() {
    if (!['index', 'catalog'].includes(g.VIEW) || (!Conf['Thread Hiding Buttons'] && !(Conf.Menu && Conf['Thread Hiding Link']) && !Conf['JSON Index'])) return;
    this.db = new DataBoard('hiddenThreads');
    if (g.VIEW === 'catalog') return catalogWatch();
    catalogSet(g.BOARD);
    $.on(d, 'IndexRefreshInternal', onIndexRefresh);
    if (Conf['Thread Hiding Buttons']) $.addClass(doc, 'thread-hide');
    Callbacks.Post.push({ name: 'Thread Hiding', cb: this.node });
  },

  node() {
    if (this.isReply || this.isClone || this.isFetchedQuote) return;

    if (Conf['Thread Hiding Buttons']) $.prepend(this.nodes.root, makeButton(this.thread, 'hide'));

    let data = ThreadHiding.db.get({boardID: this.board.ID, threadID: this.ID});
    if (data) ThreadHiding.hide(this.thread, data.makeStub, 'Hidden manually');
  },

  isHidden: (boardID, threadID) => !!(ThreadHiding.db && ThreadHiding.db.get({boardID, threadID})),

  menu: {
    init() {
      if ((g.VIEW !== 'index') || !Conf.Menu || !Conf['Thread Hiding Link']) return;

      let div = $.el('div', {
        className: 'hide-thread-link',
        textContent: 'Hide'
      });

      const apply = $.el('a', {
        textContent: 'Apply',
        href: 'javascript:;'
      });
      $.on(apply, 'click', menuHide);

      const makeStub = UI.checkbox('Stubs', 'Make stub');

      Menu.menu.addEntry({ el: div, order: 20, open({thread, isReply}) {
          if (isReply || thread.isHidden || (Conf['JSON Index'] && (Conf['Index Mode'] === 'catalog'))) return false;
          menuThread = thread;
          return true;
        },
        subEntries: [{el: apply}, {el: makeStub}]});

      div = $.el('a', {
        className: 'show-thread-link',
        textContent: 'Show',
        href: 'javascript:;'
      });
      $.on(div, 'click', menuShow);

      Menu.menu.addEntry({ el: div, order: 20, open({thread, isReply}) {
          if (isReply || !thread.isHidden || (Conf['JSON Index'] && (Conf['Index Mode'] === 'catalog'))) return false;
          menuThread = thread;
          return true;
        }
      });

      const hideStubLink = $.el('a', {
        textContent: 'Hide stub',
        href: 'javascript:;'
      });
      $.on(hideStubLink, 'click', menuHideStub);

      Menu.menu.addEntry({ el: hideStubLink, order: 15, open({thread, isReply}) {
          if (isReply || !thread.isHidden || (Conf['JSON Index'] && (Conf['Index Mode'] === 'catalog'))) return false;
          return menuThread = thread;
        }
      });
    }
  },

  saveHiddenState(thread, makeStub) {
    thread.isHidden
      ? ThreadHiding.db.set({
          boardID:  thread.board.ID,
          threadID: thread.ID,
          val: {makeStub}
        })
      : ThreadHiding.db.delete({
          boardID:  thread.board.ID,
          threadID: thread.ID
        });
    catalogSet(thread.board);
  },

  toggle(thread) {
    if (!(thread instanceof Thread)) thread = g.threads.get(this.dataset.fullID);
    thread.isHidden
      ? ThreadHiding.show(thread)
      : ThreadHiding.hide(thread, undefined, 'Hidden manually');
    ThreadHiding.saveHiddenState(thread);
  },

  hide(thread, makeStub=Conf.Stubs, reason) {
    if (thread.isHidden) return;
    const threadRoot = thread.nodes.root;
    thread.isHidden = true;
    Index.updateHideLabel();
    if (thread.catalogView && !Index.showHiddenThreads) {
      $.rm(thread.catalogView.nodes.root);
      $.event('PostsRemoved', null, Index.root);
    }

    if (!makeStub) return threadRoot.hidden = true;

    addStub(thread, threadRoot, reason);
  },

  show(thread) {
    if (thread.stub) {
      $.rm(thread.stub);
      delete thread.stub;
    }
    const threadRoot = thread.nodes.root;
    threadRoot.hidden = thread.isHidden = false;
    Index.updateHideLabel();
    if (thread.catalogView && Conf['Index Mode'] === 'catalog') {
      const { root } = thread.catalogView.nodes;

      if (Index.showHiddenThreads) {
        $.rm(root);
        $.event('PostsRemoved', null, Index.root);
      } else {
        let i = Index.sortedThreadIDs.indexOf(thread.ID) - 1;

        while (true) {
          if (i < 0) {
            $('.board').insertAdjacentElement('afterbegin', root);
            break;
          }
          const rootPrevious = d.getElementById(`t${Index.sortedThreadIDs[i]}`);
          if (rootPrevious) {
            rootPrevious.insertAdjacentElement('afterend', root)
            break;
          }
          --i;
        }

        $.event('PostsInserted', null, Index.root);
      }
    }
  }
};
export default ThreadHiding;
