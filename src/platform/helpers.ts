// This file was created because these functions on $ were sometimes not initialized yet because of circular
// dependencies, so try to keep this file without dependencies, so these functions don't have to wait for something else

/**
 * @param wait Time to wait in milliseconds.
 * @param fn The function to execute
 * @param leading Wether to run immediately, otherwise it waits for timeout even if there is no older call.
 */
export const debounce = (wait: number, fn: Function, leading = true) => {
  let lastCall = 0;
  let timeout = null;
  let that = null;
  let args = null;
  const exec = function () {
    lastCall = Date.now();
    return fn.apply(that, args);
  };
  return function () {
    args = arguments;
    that = this;
    if (leading && lastCall < (Date.now() - wait)) {
      exec();
      return;
    }
    // stop current reset
    if (timeout !== null) clearTimeout(timeout);
    // after wait, let next invocation execute immediately
    timeout = setTimeout(exec, wait);
  };
};

export function ready(fn) {
  if (document.readyState !== 'loading') {
    queueMicrotask(fn);
    return;
  }
  const cb = () => {
    document.removeEventListener('DOMContentLoaded', cb);
    fn();
  };
  document.addEventListener('DOMContentLoaded', cb);
}

export const dict = () => Object.create(null);

dict.clone = function (obj) {
  if ((typeof obj !== 'object') || (obj === null)) {
    return obj;
  } else if (obj instanceof Array) {
    const arr = [];
    for (let i = 0; i < obj.length; i++) arr.push(dict.clone(obj[i]));
    return arr;
  } else {
    const map = Object.create(null);
    for (var key in obj) {
      var val = obj[key];
      map[key] = dict.clone(val);
    }
    return map;
  }
};

export function shortFilename(filename) {
  const ext = filename.match(/\.?[^\.]*$/)[0];
  return (filename.length - ext.length) > 30
    ? `${filename.match(/(?:[\uD800-\uDBFF][\uDC00-\uDFFF]|[^]){0,25}/)[0]}(...)${ext}`
    : filename;
}

export let indexEnabled = false;

export function setIndexEnabled(val) { indexEnabled = val; }

export const requestError = ({status, statusText}) =>
  status ? `Error ${statusText} (${status})` : 'Connection Error';

dict.json = (str: string) => dict.clone(JSON.parse(str));

export const SECOND = 1000;
export const MINUTE = SECOND * 60;
export const HOUR = MINUTE * 60;
export const DAY = HOUR * 24;

export const platform = window.GM_xmlhttpRequest ? 'userscript' : 'crx';
