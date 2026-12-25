import Callbacks from "../classes/Callbacks";
import type Post from "../classes/Post";
import { g } from "../globals/globals";

type DropFirst<T extends unknown[]> = T extends [any, ...infer U] ? U : never;
type Entry = [fn: (...args: any[]) => void, args: any[]];

const recursives = new Map<string, Entry[]>();

function addRec<Fn extends (post: Post, ...args: any[]) => void>(recursive: Fn, post: Post, ...args: DropFirst<Parameters<Fn>>) {
  const entry: Entry = [recursive, args];
  const list = recursives.get(post.fullID);
  if (list) list.push(entry);
  else recursives.set(post.fullID, [entry]);
}

const Recursive = {
  init() {
    if (!['index', 'thread'].includes(g.VIEW)) return;
    Callbacks.Post.push({
      name: 'Recursive',
      cb:   this.node
    });
  },

  node(this: Post) {
    if (this.isClone || this.isFetchedQuote) return;
    for (const quote of this.quotes) {
      for (const [fn, args] of recursives.get(quote) ?? []) fn(this, ...args);
    }
  },

  rm(recursive: (...args: any[]) => void, post: Post) {
    const list = recursives.get(post.fullID);
    if (list) recursives.set(post.fullID, list.filter(([fn]) => fn !== recursive));
  },

  apply<Fn extends (post: Post, ...args: any[]) => void>(
    recursive: Fn,
    post: Post,
    ...args: DropFirst<Parameters<Fn>>
  ) {
    const {fullID} = post;
    g.posts.forEach((post) => {
      if (post.quotes.includes(fullID)) recursive(post, ...args);
    });
  },

  applyAndAdd<Fn extends (post: Post, ...args: any[]) => void>(
    recursive: Fn,
    post: Post,
    ...args: DropFirst<Parameters<Fn>>
  ) {
    Recursive.apply(recursive, post, ...args);
    addRec(recursive, post, ...args);
  },
};
export default Recursive;
