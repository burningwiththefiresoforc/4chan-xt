import ThreadWatcherPage from './ThreadWatcher/ThreadWatcher.html';
import $ from "../platform/$";
import Board from '../classes/Board';
import Callbacks from '../classes/Callbacks';
import DataBoard from '../classes/DataBoard';
import Thread from '../classes/Thread';
import Filter from '../Filtering/Filter';
import PageReady from '../main/PageReady';
import $$ from '../platform/$$';
import Config from '../config/Config';
import CrossOrigin from '../platform/CrossOrigin';
import PostRedirect from '../Posting/PostRedirect';
import QuoteYou from '../Quotelinks/QuoteYou';
import Unread from './Unread';
import UnreadIndex from './UnreadIndex';
import Header from '../General/Header';
import { Conf, d, doc, g } from '../globals/globals';
import Menu from '../Menu/Menu';
import UI from '../General/UI';
import Get from '../General/Get';
import { dict, HOUR, MINUTE, indexEnabled } from '../platform/helpers';
import Icon from '../Icons/icon';

/*
 * decaffeinate suggestions:
 * DS102: Remove unnecessary code created because of implicit returns
 * DS104: Avoid inline assignments
 * DS207: Consider shorter variations of null checks
 * Full docs: https://github.com/decaffeinate/decaffeinate/blob/main/docs/suggestions.md
 */

let watchedDB, watcherLMDB, watcherReadDB, watcherUnreadEnabled;
let watcherShortcut, watcherDialog, watcherStatus, watcherList, watcherRefreshButton;
let watcherSyncing, watcherTimeout, sitePrefixes;
let watcherRequests = [];
let watcherFetched = 0;

const isThreadWatched = thread => !!watchedDB?.get({boardID: thread.board.ID, threadID: thread.ID});

function setWatchToggler(toggler, isWatched) {
  toggler.classList.toggle('watched', isWatched);
  toggler.title = `${isWatched ? 'Unwatch' : 'Watch'} Thread`;
}

function addWatcherDialog() {
  if (!PageReady.isThisPageLegit()) return;
  buildWatcher();
  $.prepend(d.body, watcherDialog);
}

const watchedOpener = selector => function () {
  if ($.hasClass(this, 'disabled')) return;
  for (const a of $$(selector, watcherList)) $.open(a.href);
  $.event('CloseMenu');
};

const watchedPruner = test => function () {
  if ($.hasClass(this, 'disabled')) return;
  for (const {siteID, boardID, threadID, data} of getWatched()) {
    if (test(data)) watchedDB.delete({siteID, boardID, threadID});
  }
  refreshWatcher(true);
  $.event('CloseMenu');
};

const openAllWatched = watchedOpener('a.watcher-link');
const openUnreadWatched = watchedOpener('.replies-unread > a.watcher-link');
const openDeadWatched = watchedOpener('.dead-thread.replies-unread > a.watcher-link');
const pruneDeadWatched = watchedPruner(data => data.isDead);
const pruneReadDeadWatched = watchedPruner(data => data.isDead && !data.unread);

function clearWatched() {
  if (!confirm("Delete ALL threads from watcher?")) return;
  for (const {siteID, boardID, threadID} of getWatched()) {
    watchedDB.delete({siteID, boardID, threadID});
  }
  refreshWatcher(true);
  $.event('CloseMenu');
}

function dismissWatcherQuotes() {
  for (const {siteID, boardID, threadID, data} of getWatched()) {
    if (data.quotingYou) ThreadWatcher.update(siteID, boardID, threadID, {dismiss: data.quotingYou || 0});
  }
  $.event('CloseMenu');
}

function onWatchClick() {
  const {thread} = Get.postFromNode(this);
  ThreadWatcher.toggle(thread, true);
}

function onUnwatchClick() {
  const {siteID} = this.parentNode.dataset;
  const [boardID, threadID] = this.parentNode.dataset.fullID.split('.');
  removeWatched(siteID, boardID, +threadID, undefined, true);
}

function onWatcherPost(e) {
  const {boardID, threadID, postID} = e.detail;
  const cb = PostRedirect.delay();
  if (postID === threadID) {
    if (Conf['Auto Watch']) addWatchedRaw(boardID, threadID, {}, cb, true);
  } else if (Conf['Auto Watch Reply']) {
    addWatched(
      g.threads.get(boardID + '.' + threadID) || new Thread(threadID, g.boards[boardID] || new Board(boardID)),
      cb, true);
  }
}

function onWatcherIndexUpdate(e) {
  const siteID  = g.SITE.ID;
  const boardID = g.BOARD.ID;
  let nKilled = 0;
  for (var threadID in watchedDB.data[siteID]?.boards[boardID]) {
    // Don't prune threads that have yet to appear in index.
    var data = watchedDB.data[siteID].boards[boardID][threadID];
    if (!data?.isDead && !e.detail.threads.includes(`${boardID}.${threadID}`)) {
      if (!e.detail.threads.some(fullID => +fullID.split('.')[1] > threadID)) continue;
      if (Conf['Auto Prune'] || !(data && (typeof data === 'object'))) { // corrupt data
        watchedDB.delete({boardID, threadID});
        nKilled++;
      } else {
        fetchThreadStatus({siteID, boardID, threadID, data});
      }
    }
  }
  if (nKilled) refreshWatcher();
}

function onWatcherThreadUpdate(e) {
  const thread = g.threads.get(e.detail.threadID);
  if (!e.detail[404] || !isThreadWatched(thread)) return;
  // Update dead status.
  addWatched(thread);
}

function queueWatcherFetch(url, {siteID, force}, args, cb) {
  if (watcherRequests.length === 0) {
    watcherStatus.textContent = '...';
    $.addClass(watcherRefreshButton, 'spin');
  }
  const onloadend = function() {
    if (this.finished) return;
    this.finished = true;
    watcherFetched++;
    watcherFetched === watcherRequests.length
      ? clearWatcherRequests()
      : watcherStatus.textContent = `${Math.round((watcherFetched / watcherRequests.length) * 100)}%`;
    cb.apply(this, args);
  };
  const ajax = siteID === g.SITE.ID ? $.ajax : CrossOrigin.ajax;
  if (force) delete $.lastModified.ThreadWatcher?.[url];
  const req = $.whenModified( url, 'ThreadWatcher', onloadend, { timeout: MINUTE, ajax });
  watcherRequests.push(req);
}

function clearWatcherRequests() {
  watcherRequests = [];
  watcherFetched = 0;
  watcherStatus.textContent = '';
  $.rmClass(watcherRefreshButton, 'spin');
}

function abortWatcherRequests() {
  watcherSyncing = false;
  for (const req of watcherRequests) {
    if (!req.finished) {
      req.finished = true;
      req.abort();
    }
  }
  clearWatcherRequests();
}

function initWatcherLastModified() {
  const lm = $.lastModified.ThreadWatcher || ($.lastModified.ThreadWatcher = dict());
  for (var siteID in watcherLMDB.data) {
    var boards = watcherLMDB.data[siteID];
    for (var boardID in boards.boards) {
      var data = boards.boards[boardID];
      if (watchedDB.get({siteID, boardID})) {
        for (var url in data) {
          lm[url] = data[url];
        }
      } else {
        watcherLMDB.delete({siteID, boardID});
      }
    }
  }
}

function fetchAutoWatcher() {
  clearTimeout(watcherTimeout);
  if (!Conf['Auto Update Thread Watcher']) return;
  const interval = Conf['Show Page'] || (watcherUnreadEnabled && Conf['Show Unread Count']) ? 5 * MINUTE : 2 * HOUR;
  const now = Date.now();
  let middle = watchedDB.data.lastChecked || 0;
  if ((now - interval >= middle || middle > now) && !d.hidden && d.hasFocus()) fetchAllWatched(interval);
  watcherTimeout = setTimeout(fetchAutoWatcher, interval);
}

function fetchAllWatched(interval=0) {
  watcherStatus.textContent = '...';
  $.addClass(watcherRefreshButton, 'spin');
  watcherSyncing = true;
  const dbs = [watchedDB, watcherReadDB, QuoteYou.db].filter(x => x);
  let n = 0;
  dbs.map((dbi) =>
    dbi.forceSync(function() {
      if (++n === dbs.length) {
        if (!watcherSyncing) return; // aborted
        watcherSyncing = false;
        let middle = Date.now() - (watchedDB.data.lastChecked || 0);
        if (0 > middle || middle >= interval) { // not checked in another tab
          // XXX On vichan boards, last_modified field of threads.json does not account for sage posts.
          // Occasionally check replies field of catalog.json to find these posts.
          const now = Date.now();
          let middle1 = watchedDB.data.lastChecked2 || 0;
          const deep = !(now - (2 * HOUR) < middle1 && middle1 <= now);
          const boards = getWatched(true);
          for (var board of boards) fetchWatchedBoard(board, deep);
          watchedDB.setLastChecked();
          if (deep) watchedDB.setLastChecked('lastChecked2');
        }
        if (watcherFetched === watcherRequests.length) clearWatcherRequests();
      }
    }));
}

function fetchWatchedBoard(board, deep) {
  if (!board.some(thread => !thread.data.isDead)) return;
  let force = false;
  for (var thread of board) {
    var {data} = thread;
    if (!data.isDead && (data.last !== -1)) {
      if (Conf['Show Page'] && (data.page == null)) force = true;
      if (data.modified == null) force = thread.force = true;
    }
  }
  const {siteID, boardID} = board[0];
  const site = g.sites[siteID];
  if (!site) return;
  const urlF = deep && site.threadModTimeIgnoresSage ? 'catalogJSON' : 'threadsListJSON';
  const url = site.urls[urlF]?.({siteID, boardID});
  if (!url) return;
  queueWatcherFetch(url, {siteID, force}, [board, url], parseWatchedBoard);
}

function parseWatchedBoard(board, url) {
  if (this.status !== 200) return;
  let page, thread;
  const {siteID, boardID} = board[0];
  const lmDate = this.getResponseHeader('Last-Modified');
  watcherLMDB.extend({siteID, boardID, val: $.item(url, lmDate)});
  const threads = dict();
  let pageLength = 0;
  let nThreads = 0;
  let oldest = null;
  try {
    pageLength = this.response[0]?.threads.length || 0;
    for (let i = 0; i < this.response.length; i++) {
      page = this.response[i];
      for (var item of page.threads) {
        threads[item.no] = {
          page: i + 1,
          index: nThreads,
          modified: item.last_modified,
          replies: item.replies
        };
        nThreads++;
        if ((oldest == null) || (item.no < oldest)) oldest = item.no;
      }
    }
  } catch (error) {
    for (thread of board) fetchThreadStatus(thread);
    return;
  }
  for (thread of board) {
    var {threadID, data} = thread;
    if (threads[threadID]) {
      var index, modified, replies;
      ({page, index, modified, replies} = threads[threadID]);
      if (Conf['Show Page']) {
        const lastPage = index >= (nThreads - pageLength);
        ThreadWatcher.update(siteID, boardID, threadID, {page, lastPage});
      }
      if (watcherUnreadEnabled && Conf['Show Unread Count']) {
        if ((modified !== data.modified) || ((replies != null) && (replies !== data.replies))) {
          (thread.newData || (thread.newData = {})).modified = modified;
          fetchThreadStatus(thread);
        }
      }
    } else {
      fetchThreadStatus(thread);
    }
  }
}

function fetchThreadStatus(thread) {
  const {siteID, boardID, threadID, data, force} = thread;
  const url = g.sites[siteID]?.urls.threadJSON?.({siteID, boardID, threadID});
  if (!url) return;
  if (data.isDead && !force) return;
  if (data.last === -1) return; // 404 or no JSON API
  queueWatcherFetch(url, {siteID, force}, [thread], parseThreadStatus);
}

function parseThreadStatus(thread, isArchiveURL) {
  let isDead, last;
  let {siteID, boardID, threadID, data, newData, force} = thread;
  const site = g.sites[siteID];
  if ((this.status === 200) && this.response) {
    last = this.response.posts[this.response.posts.length-1].no;
    const replies = this.response.posts.length-1;
    let isArchived = !!(this.response.posts[0].archived || isArchiveURL);
    isDead = isArchived;
    if (isDead && Conf['Auto Prune']) {
      removeWatched(siteID, boardID, threadID);
      return;
    }

    if ((last === data.last) && (isDead === data.isDead) && (isArchived === data.isArchived)) {
      if (newData) ThreadWatcher.update(siteID, boardID, threadID, {...newData, replies});
      return;
    }

    const lastReadPost = watcherReadDB.get({siteID, boardID, threadID, defaultValue: 0});
    let unread = data.unread || 0;
    let quotingYou = data.quotingYou || 0;
    const youOP = !!QuoteYou.db?.get({siteID, boardID, threadID, postID: threadID});

    for (var postObj of this.response.posts) {
      if ((postObj.no <= (data.last || 0)) || (postObj.no <= lastReadPost)) continue;
      if (QuoteYou.db?.get({siteID, boardID, threadID, postID: postObj.no})) continue;

      var quotesYou = false;
      if (!Conf['Require OP Quote Link'] && youOP) {
        quotesYou = true;
      } else if (QuoteYou.db && postObj.com) {
        var match;
        var regexp = site.regexp.quotelinkHTML;
        regexp.lastIndex = 0;
        while (match = regexp.exec(postObj.com)) {
          if (QuoteYou.db.get({
            siteID,
            boardID:  match[1] ? encodeURIComponent(match[1]) : boardID,
            threadID: match[2] || threadID,
            postID:   match[3] || match[2] || threadID
          })) {
            quotesYou = true;
            break;
          }
        }
      }

      if ((!unread || (!quotingYou && quotesYou)) && Filter.isHidden(site.Build.parseJSON(postObj, {siteID, boardID}))) continue;

      unread++;
      if (quotesYou) quotingYou = postObj.no;
    }

    if (!newData) newData = {};
    $.extend(newData, {last, replies, isDead, isArchived, unread, quotingYou});
    ThreadWatcher.update(siteID, boardID, threadID, newData);

  } else if (this.status === 404) {

    const archiveURL = g.sites[siteID]?.urls.archivedThreadJSON?.({siteID, boardID, threadID});
    if (!isArchiveURL && archiveURL)
      queueWatcherFetch(archiveURL, {siteID, force}, [thread, true], parseThreadStatus);
    else if (site.mayLackJSON && (data.last == null))
      ThreadWatcher.update(siteID, boardID, threadID, {last: -1});
    else
      ThreadWatcher.update(siteID, boardID, threadID, {isDead: true});

  }
}

function getWatched(groupByBoard) {
  const all = [];
  for (var siteID in watchedDB.data) {
    var boards = watchedDB.data[siteID];
    for (var boardID in boards.boards) {
      var threads = boards.boards[boardID];
      if (Conf['Current Board'] && ((siteID !== g.SITE.ID) || (boardID !== g.BOARD.ID))) continue;
      var cont;
      if (groupByBoard) all.push(cont = []);
      for (var threadID in threads) {
        var data = threads[threadID];
        if (data && (typeof data === 'object'))
          (groupByBoard ? cont : all).push({siteID, boardID, threadID, data});
      }
    }
  }
  return all;
}

function makeWatcherLine(siteID, boardID, threadID, data) {
  const x = $.el('a', {
    textContent: '✕',
    href: 'javascript:;'
  });
  Icon.set(x, 'xmark');
  $.on(x, 'click', onUnwatchClick);

  let {excerpt, isArchived} = data;
  if (!excerpt) excerpt = `/${boardID}/ - No.${threadID}`;
  if (Conf['Show Site Prefix']) excerpt = sitePrefixes[siteID] + excerpt;

  const link = $.el('a', {
    href: g.sites[siteID]?.urls.thread({siteID, boardID, threadID}, isArchived) || '',
    title: excerpt,
    className: 'watcher-link'
  });

  if (Conf['Show Page'] && (data.page != null))
    $.add(link, $.el('span', {
      textContent: `[${data.page}]`,
      className: 'watcher-page'
    }));

  if (watcherUnreadEnabled && Conf['Show Unread Count'] && (data.unread != null))
    $.add(link, $.el('span', {
      textContent: `(${data.unread})`,
      className: 'watcher-unread'
    }));

  $.add(link, $.el('span', {
    textContent: excerpt,
    className: 'watcher-title'
  }));

  const div = $.el('div');
  const fullID = `${boardID}.${threadID}`;
  div.dataset.fullID = fullID;
  div.dataset.siteID = siteID;
  if ((g.VIEW === 'thread') && (fullID === `${g.BOARD}.${g.THREADID}`)) $.addClass(div, 'current');
  if (data.isDead) $.addClass(div, 'dead-thread');
  if (Conf['Show Page']) {
    if (data.lastPage) $.addClass(div, 'last-page');
    if (data.page != null) div.dataset.page = data.page;
  }
  if (watcherUnreadEnabled && Conf['Show Unread Count']) {
    if (data.unread === 0) $.addClass(div, 'replies-read');
    if (data.unread) $.addClass(div, 'replies-unread');
    if ((data.quotingYou || 0) > (data.dismiss || 0)) $.addClass(div, 'replies-quoting-you');
  }
  $.add(div, [x, $.tn(' '), link]);
  return div;
}

function setSitePrefixes(threads) {
  const prefixes = dict();
  for (var {siteID} of threads) {
    if (siteID in prefixes) continue;
    var len = 0;
    var prefix = '';
    var conflicts = Object.keys(prefixes);
    while (conflicts.length > 0) {
      len++;
      prefix = siteID.slice(0, len);
      var conflicts2 = [];
      for (var siteID2 of conflicts) {
        if (siteID2.slice(0, len) === prefix)
          conflicts2.push(siteID2);
        else if (prefixes[siteID2].length < len)
          prefixes[siteID2] = siteID2.slice(0, len);
      }
      conflicts = conflicts2;
    }
    prefixes[siteID] = prefix;
  }
  sitePrefixes = prefixes;
}

function buildWatcher() {
  const nodes = [];
  const threads = getWatched();
  setSitePrefixes(threads);
  for (var {siteID, boardID, threadID, data} of threads) {

    // Add missing excerpt for threads added by Auto Watch
    let thread = g.threads.get(`${boardID}.${threadID}`);
    if ((data.excerpt == null) && (siteID === g.SITE.ID) && thread && thread.OP)
      watchedDB.extend({boardID, threadID, val: {excerpt: Get.threadExcerpt(thread)}});

    nodes.push(makeWatcherLine(siteID, boardID, threadID, data));
  }
  $.rmAll(watcherList);
  $.add(watcherList, nodes);

  refreshWatcherIcon();
}

function refreshWatcher(manual) {
  buildWatcher();

  g.threads.forEach((thread) => {
    const isWatched = isThreadWatched(thread);
    if (thread.OP) {
      for (var post of [thread.OP, ...thread.OP.clones]) {
        let toggler = $('.watch-thread-link', post.nodes.info);
        if (toggler) setWatchToggler(toggler, isWatched);
      }
    }
    if (thread.catalogView) thread.catalogView.nodes.root.classList.toggle('watched', isWatched);
  });

  if (Conf['Pin Watched Threads']) $.event('SortIndex', {deferred: !(manual && Conf['Index Mode'] === 'catalog')});
}

function refreshWatcherIcon() {
  for (const className of ['replies-unread', 'replies-quoting-you'])
    watcherShortcut.classList.toggle(className, !!$(`.${className}`, watcherDialog));
}

function addWatched(thread, cb, manual) {
  const data     = {};
  const siteID   = g.SITE.ID;
  const boardID  = thread.board.ID;
  const threadID = thread.ID;
  if (thread.isDead) {
    if (Conf['Auto Prune'] && watchedDB.get({boardID, threadID})) {
      removeWatched(siteID, boardID, threadID, cb);
      return;
    }
    data.isDead = true;
  }
  if (thread.OP) data.excerpt = Get.threadExcerpt(thread);
  addWatchedRaw(boardID, threadID, data, cb, manual);
}

function addWatchedRaw(boardID, threadID, data, cb, manual) {
  const oldData = watchedDB.get({ boardID, threadID, defaultValue: dict() });
  delete oldData.last;
  delete oldData.modified;
  $.extend(oldData, data);
  watchedDB.set({boardID, threadID, val: oldData}, cb);
  refreshWatcher(manual);
  const thread = {siteID: g.SITE.ID, boardID, threadID, data, force: true};

  if (Conf['Show Page'] && !data.isDead)
    fetchWatchedBoard([thread]);
  else if (watcherUnreadEnabled && Conf['Show Unread Count'])
    fetchThreadStatus(thread);
}

function removeWatched(siteID, boardID, threadID, cb, manual) {
  watchedDB.delete({siteID, boardID, threadID}, cb);
  refreshWatcher(manual);
}

function addWatcherHeaderEntry() {
  if (g.VIEW !== 'thread') return;
  const entryEl = $.el('a', {href: 'javascript:;'});
  Header.menu.addEntry({
    el: entryEl,
    order: 60,
    open() {
      const [addClass, rmClass, text] = !!watchedDB.get({boardID: g.BOARD.ID, threadID: g.THREADID})
        ? ['unwatch-thread', 'watch-thread', 'Unwatch thread']
        : ['watch-thread', 'unwatch-thread', 'Watch thread'];
      $.addClass(entryEl, addClass);
      $.rmClass(entryEl, rmClass);
      entryEl.textContent = text;
      return true;
    }
  });
  $.on(entryEl, 'click', () => ThreadWatcher.toggle(g.threads.get(`${g.BOARD}.${g.THREADID}`), true));
}

function addWatcherMenuEntries(menu) {
  const enabledWhen = (test) => function () {
    this.el.classList.toggle('disabled', !test());
    return true;
  };

  const toggleDisabledDead = enabledWhen(() => $('.dead-thread', watcherList));
  const hasThreads = enabledWhen(() => watcherList.firstElementChild);

  const entries = [
    {
      text: 'Open all threads',
      cb: openAllWatched,
      open: hasThreads
    },
    {
      text: 'Clear all threads',
      cb: clearWatched,
      open: hasThreads
    },
    {
      text: 'Open unread threads',
      cb: openUnreadWatched,
      open: enabledWhen(() => $('.replies-unread', watcherList))
    },
    {
      text: 'Open unread dead threads',
      cb: openDeadWatched,
      open: toggleDisabledDead
    },
    {
      text: 'Prune all dead threads',
      cb: pruneDeadWatched,
      open: toggleDisabledDead
    },
    {
      text: 'Prune read dead threads',
      cb: pruneReadDeadWatched,
      open: toggleDisabledDead
    },
    {
      text: 'Dismiss posts quoting you',
      title: 'Unhighlight the thread watcher icon and threads until there are new replies quoting you.',
      cb: dismissWatcherQuotes,
      open: enabledWhen(() => $.hasClass(watcherShortcut, 'replies-quoting-you'))
    }
  ];

  for (var {text, title, cb, open} of entries) {
    var entry = {
      el: $.el('a', {
        textContent: text,
        href: 'javascript:;'
      })
    };
    if (title) entry.el.title = title;
    $.on(entry.el, 'click', cb);
    entry.open = open.bind(entry);
    menu.addEntry(entry);
  }

  // Settings checkbox entries:
  for (var name in Config.threadWatcher) {
    addWatcherCheckbox(menu, name, Config.threadWatcher[name][1]);
  }
}

function addWatcherCheckbox(menu, name, desc) {
  const entry = {
    type: 'thread watcher',
    el: UI.checkbox(name, name.replace(' Thread Watcher', ''))
  };
  entry.el.title = desc;
  const input = entry.el.firstElementChild;
  if ((name === 'Show Unread Count') && !watcherUnreadEnabled) {
    input.disabled = true;
    $.addClass(entry.el, 'disabled');
    entry.el.title += '\n[Remember Last Read Post is disabled.]';
  }
  $.on(input, 'change', $.cb.checked);
  if (['Current Board', 'Show Page', 'Show Unread Count', 'Show Site Prefix'].includes(name))
    $.on(input, 'change', () => refreshWatcher());
  if (['Show Page', 'Show Unread Count', 'Auto Update Thread Watcher'].includes(name))
    $.on(input, 'change', fetchAutoWatcher);

  menu.addEntry(entry);
}

var ThreadWatcher = {
  init() {
    if (!(this.enabled = Conf['Thread Watcher'])) return;

    const sc = watcherShortcut = $.el('a', {
      id:    'watcher-link',
      title: 'Thread Watcher',
      href:  'javascript:;'
    });
    Icon.set(sc, 'eye', 'Watcher');

    watchedDB     = new DataBoard('watchedThreads', refreshWatcher, true);
    watcherLMDB   = new DataBoard('watcherLastModified', null, true);
    watcherDialog = UI.dialog('thread-watcher', { innerHTML: ThreadWatcherPage });
    watcherStatus = $('#watcher-status', watcherDialog);
    watcherList   = watcherDialog.lastElementChild;
    watcherRefreshButton = $('.refresh', watcherDialog);
    const closeButton = $('.move > .close', watcherDialog);
    watcherReadDB = Unread.db || UnreadIndex.db || new DataBoard('lastReadPosts');
    watcherUnreadEnabled = Conf['Remember Last Read Post'];

    Icon.set(watcherRefreshButton, 'refresh');
    Icon.set($('.menu-button', watcherDialog), 'caretDown');
    Icon.set(closeButton, 'xmark');

    $.on(d, 'QRPostSuccessful', onWatcherPost);
    $.on(sc, 'click', this.toggleWatcher);
    $.on(watcherRefreshButton, 'click', this.buttonFetchAll);
    $.on(closeButton, 'click', this.toggleWatcher);

    addWatcherHeaderEntry();
    $.onExists(doc, 'body', addWatcherDialog);

    if (g.VIEW === 'index')
      $.on(d, 'IndexUpdate', onWatcherIndexUpdate);
    else if (g.VIEW === 'thread')
      $.on(d, 'ThreadUpdate', onWatcherThreadUpdate);

    if (Conf['Fixed Thread Watcher']) $.addClass(doc, 'fixed-watcher');
    if (!Conf['Persistent Thread Watcher']) {
      $.addClass(sc, 'disabled');
      watcherDialog.hidden = true;
    }

    Header.addShortcut('watcher', sc, 510);

    initWatcherLastModified();
    fetchAutoWatcher();
    $.on(window, 'visibilitychange focus', () => $.queueTask(fetchAutoWatcher));

    if (Conf.Menu && indexEnabled) {
      Menu.menu.addEntry({
        el: $.el('a', {
          href:      'javascript:;',
          className: 'has-shortcut-text'
        },
          {innerHTML: '<span></span><span class="shortcut-text">Alt+click</span>'}),
        order: 6,
        open({thread}) {
          if (Conf['Index Mode'] !== 'catalog') return false;
          this.el.firstElementChild.textContent = isThreadWatched(thread)
            ? 'Unwatch' : 'Watch';
          if (this.cb) $.off(this.el, 'click', this.cb);
          this.cb = () => {
            $.event('CloseMenu');
            ThreadWatcher.toggle(thread, true);
          };
          $.on(this.el, 'click', this.cb);
          return true;
        }
      });
    }

    if (!['index', 'thread'].includes(g.VIEW)) return;

    Callbacks.Post.push({
      name: 'Thread Watcher',
      cb:   this.node
    });
    Callbacks.CatalogThread.push({
      name: 'Thread Watcher',
      cb:   this.catalogNode
    });
  },

  isWatchedRaw: (boardID, threadID) => !!watchedDB?.get({boardID, threadID}),

  node() {
    let toggler;
    if (this.isReply) return;
    if (this.isClone) {
      toggler = $('.watch-thread-link', this.nodes.info);
    } else {
      toggler = $.el('button', {
        type: 'button',
        className: 'watch-thread-link'
      });
      Icon.set(toggler, 'heart');
      $.before($('input', this.nodes.info), toggler);
    }
    const siteID = g.SITE.ID;
    const boardID = this.board.ID;
    const threadID = this.thread.ID;
    const data = watchedDB.get({siteID, boardID, threadID});
    setWatchToggler(toggler, !!data);
    $.on(toggler, 'click', onWatchClick);

    // Add missing excerpt for threads added by Auto Watch
    if (data && (data.excerpt == null))
      $.queueTask(() => {
        ThreadWatcher.update(siteID, boardID, threadID, {excerpt: Get.threadExcerpt(this.thread)});
      });
  },

  catalogNode() {
    if (isThreadWatched(this.thread)) $.addClass(this.nodes.root, 'watched');
    $.on(this.nodes.root, 'mousedown click', e => {
      if ((e.button !== 0) || !e.altKey) return;
      if (e.type === 'click') ThreadWatcher.toggle(this.thread, true);
      e.preventDefault();
    });
  }, // Also on mousedown to prevent highlighting thumbnail in Firefox.

  toggleWatcher() {
    $.toggleClass(watcherShortcut, 'disabled');
    watcherDialog.hidden = !watcherDialog.hidden;
  },

  buttonFetchAll() {
    watcherSyncing || watcherRequests.length
      ? abortWatcherRequests() : fetchAllWatched();
  },

  update(siteID, boardID, threadID, newData) {
    let data, key, line, val;
    if (!(data = watchedDB?.get({siteID, boardID, threadID}))) return;
    if (newData.isDead && Conf['Auto Prune']) {
      removeWatched(siteID, boardID, threadID);
      return;
    }
    if (newData.isDead || (newData.last === -1)) {
      for (key of ['isArchived', 'page', 'lastPage', 'unread', 'quotingYou']) {
        if (!(key in newData)) newData[key] = undefined;
      }
    }
    if ((newData.last != null) && (newData.last < data.last)) newData.modified = undefined;
    let n = 0;
    for (key in newData) {
      val = newData[key];
      if (data[key] !== val) n++;
    }
    if (!n) return;
    watchedDB.extend({siteID, boardID, threadID, val: newData});
    if (line = $(`#watched-threads > [data-site-i-d='${siteID}'][data-full-i-d='${boardID}.${threadID}']`, watcherDialog)) {
      const newLine = makeWatcherLine(siteID, boardID, threadID, data);
      $.replace(line, newLine);
      refreshWatcherIcon();
    } else {
      refreshWatcher();
    }
  },

  set404(boardID, threadID, cb) {
    let data = watchedDB?.get({boardID, threadID});
    if (!data) return cb();
        if (Conf['Auto Prune']) return watchedDB.delete({boardID, threadID}, cb);
    if (data.isDead && data.isArchived == null && data.page == null && data.lastPage == null && data.unread == null && data.quotingYou == null) return cb();
    watchedDB.extend({boardID, threadID, val: {isDead: true, isArchived: undefined, page: undefined, lastPage: undefined, unread: undefined, quotingYou: undefined}}, cb);
  },

  toggle(thread, manual) {
    const siteID   = g.SITE.ID;
    const boardID  = thread.board.ID;
    const threadID = thread.ID;
    watchedDB.get({boardID, threadID})
      ? removeWatched(siteID, boardID, threadID, undefined, manual)
      : addWatched(thread, undefined, manual);
  },

  menu: {
    init() {
      if (!Conf['Thread Watcher']) return;
      const menu = new UI.Menu('thread watcher');
      $.on($('.menu-button', watcherDialog), 'click', function(e) {
        menu.toggle(e, this, ThreadWatcher);
      });
      addWatcherMenuEntries(menu);
    }
  }
};
export default ThreadWatcher;
