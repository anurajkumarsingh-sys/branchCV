const mongoose = require('mongoose');

function createCollectionStub(Model, uniqueKeys = []) {
  const store = new Map();
  const originals = {
    create: Model.create,
    find: Model.find,
    findOne: Model.findOne,
    findById: Model.findById,
    findOneAndUpdate: Model.findOneAndUpdate,
    updateOne: Model.updateOne,
    deleteOne: Model.deleteOne,
    deleteMany: Model.deleteMany,
  };

  function matches(doc, filter = {}) {
    return Object.entries(filter).every(([key, cond]) => {
      const val = doc[key];
      if (cond && typeof cond === 'object' && !(cond instanceof mongoose.Types.ObjectId) && !(cond instanceof Date)) {
        if ('$in' in cond) return cond.$in.some((item) => String(item) === String(val));
      }
      if (cond === null) return val === null || val === undefined;
      if (val === null || val === undefined) return false;
      return String(val) === String(cond);
    });
  }

  function applySelect(obj, selectStr) {
    if (!selectStr) return obj;
    const copy = { ...obj };
    const tokens = selectStr.trim().split(/\s+/);
    if (tokens.every((t) => t.startsWith('-'))) {
      for (const t of tokens) delete copy[t.slice(1)];
      return copy;
    }
    const picked = { _id: obj._id };
    for (const t of tokens) {
      const field = t.startsWith('+') ? t.slice(1) : t;
      if (field in obj) picked[field] = obj[field];
    }
    return picked;
  }

  function wrapDoc(raw, selectStr = null) {
    const projected = applySelect(raw, selectStr);
    return {
      ...projected,
      async save() {
        const stored = store.get(String(this._id));
        if (stored) {
          for (const [k, v] of Object.entries(this)) {
            if (typeof v !== 'function' && k !== 'save' && k !== 'toJSON') {
              stored[k] = v;
            }
          }
        }
        return this;
      },
      toJSON() {
        const out = {};
        for (const [k, v] of Object.entries(this)) {
          if (typeof v !== 'function' && k !== 'passwordHash' && k !== '__v') {
            out[k] = v;
          }
        }
        return out;
      },
    };
  }

  function makeQuery(execFn, isArray = false) {
    let selectStr = null;
    let sortSpec = null;
    const q = {
      select(s) {
        selectStr = s;
        return q;
      },
      sort(s) {
        sortSpec = s;
        return q;
      },
      lean() {
        return q;
      },
      then(resolve, reject) {
        try {
          let result = execFn();
          if (isArray) {
            if (sortSpec) {
              const [[field, dir]] = Object.entries(sortSpec);
              result = [...result].sort((a, b) => {
                const av = a[field] instanceof Date ? a[field].getTime() : a[field];
                const bv = b[field] instanceof Date ? b[field].getTime() : b[field];
                return dir < 0 ? (bv > av ? 1 : bv < av ? -1 : 0) : (av > bv ? 1 : av < bv ? -1 : 0);
              });
            }
            return Promise.resolve(result.map((r) => wrapDoc(r, selectStr))).then(resolve, reject);
          }
          if (!result) return Promise.resolve(null).then(resolve, reject);
          return Promise.resolve(wrapDoc(result, selectStr)).then(resolve, reject);
        } catch (err) {
          return Promise.reject(err).then(resolve, reject);
        }
      },
    };
    return q;
  }

  Model.create = async (data) => {
    for (const keyFields of uniqueKeys) {
      for (const existing of store.values()) {
        if (keyFields.every((f) => data[f] !== undefined && String(existing[f]) === String(data[f]))) {
          const err = new Error(`E11000 duplicate key on ${keyFields.join(',')}`);
          err.code = 11000;
          throw err;
        }
      }
    }
    const now = new Date();
    const raw = { _id: new mongoose.Types.ObjectId(), createdAt: now, updatedAt: now, ...data };
    if (Model.modelName === 'ResumeRepo') raw.defaultBranchName = raw.defaultBranchName || 'main';
    if (Model.modelName === 'Branch') {
      raw.headCommitId = raw.headCommitId ?? null;
      raw.parentBranchName = raw.parentBranchName ?? null;
      raw.baseCommitId = raw.baseCommitId ?? null;
    }
    if (Model.modelName === 'Comment') {
      raw.status = raw.status || 'open';
      raw.authorId = raw.authorId ?? null;
      raw.suggestedText = raw.suggestedText ?? null;
    }
    if (Model.modelName === 'ShareLink') {
      raw.isRevoked = raw.isRevoked ?? false;
    }
    store.set(String(raw._id), raw);
    return wrapDoc(raw);
  };

  Model.find = (filter) => makeQuery(() => Array.from(store.values()).filter((d) => matches(d, filter)), true);
  Model.findOne = (filter) => makeQuery(() => Array.from(store.values()).find((d) => matches(d, filter)) || null);
  Model.findById = (id) => makeQuery(() => store.get(String(id)) || null);

  Model.findOneAndUpdate = async (filter, update) => {
    const found = Array.from(store.values()).find((d) => matches(d, filter));
    if (!found) return null;
    if (update.$set) Object.assign(found, update.$set);
    found.updatedAt = new Date();
    return wrapDoc(found);
  };

  Model.updateOne = async (filter, update) => {
    const found = Array.from(store.values()).find((d) => matches(d, filter));
    if (!found) return { modifiedCount: 0 };
    if (update.$set) Object.assign(found, update.$set);
    return { modifiedCount: 1 };
  };

  Model.deleteOne = async (filter) => {
    const found = Array.from(store.values()).find((d) => matches(d, filter));
    if (!found) return { deletedCount: 0 };
    store.delete(String(found._id));
    return { deletedCount: 1 };
  };

  Model.deleteMany = async (filter) => {
    let count = 0;
    for (const [id, d] of store.entries()) {
      if (matches(d, filter)) {
        store.delete(id);
        count++;
      }
    }
    return { deletedCount: count };
  };

  return { store, restore: () => Object.assign(Model, originals) };
}

module.exports = { createCollectionStub };
