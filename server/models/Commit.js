const mongoose = require('mongoose');

const deltaOpSchema = new mongoose.Schema(
  {
    op: {
      type: String,
      enum: ['equal', 'insert', 'delete'],
      required: true,
    },
    count: {
      type: Number,
      min: 0,
      validate: {
        validator: (v) => v === undefined || Number.isInteger(v),
        message: 'count must be an integer',
      },
    },
    lines: {
      type: [String],
      default: undefined,
    },
  },
  { _id: false }
);

const commitSchema = new mongoose.Schema(
  {
    repoId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ResumeRepo',
      required: true,
    },
    branchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Branch',
      required: true,
    },
    parentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Commit',
      default: null,
    },
    secondParentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Commit',
      default: null,
    },
    depth: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'depth must be an integer',
      },
    },
    isSnapshot: {
      type: Boolean,
      required: true,
      default: false,
    },
    snapshotContent: {
      type: String,
      default: null,
    },
    delta: {
      type: [deltaOpSchema],
      default: null,
    },
    message: {
      type: String,
      required: [true, 'Commit message is required'],
      trim: true,
      maxlength: 200,
    },
    authorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    shortHash: {
      type: String,
      required: true,
      match: [/^[a-f0-9]{7}$/, 'shortHash must be 7 lowercase hex characters'],
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

commitSchema.pre('validate', function () {
  if (this.depth === 0 && !this.isSnapshot) {
    this.invalidate('isSnapshot', 'Root commit (depth 0) must be a snapshot');
  }
  if (this.isSnapshot && typeof this.snapshotContent !== 'string') {
    this.invalidate('snapshotContent', 'Snapshot commit must include snapshotContent string');
  }
  if (!this.isSnapshot && !this.parentId) {
    this.invalidate('parentId', 'Delta commit must reference a parentId');
  }
  if (!this.isSnapshot && !Array.isArray(this.delta)) {
    this.invalidate('delta', 'Delta commit must include a delta operations array');
  }
});

commitSchema.index({ branchId: 1, depth: -1 });
commitSchema.index({ repoId: 1, shortHash: 1 });
commitSchema.index({ repoId: 1, createdAt: -1 });

module.exports = mongoose.model('Commit', commitSchema);
