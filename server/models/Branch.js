const mongoose = require('mongoose');

const branchSchema = new mongoose.Schema(
  {
    repoId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ResumeRepo',
      required: true,
    },
    name: {
      type: String,
      required: [true, 'Branch name is required'],
      trim: true,
      maxlength: 60,
      match: [
        /^[a-zA-Z0-9._/-]+$/,
        'Branch name may only contain letters, numbers, dots, underscores, hyphens, and slashes',
      ],
    },
    headCommitId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Commit',
      default: null,
    },
    parentBranchName: {
      type: String,
      default: null,
      trim: true,
    },
    baseCommitId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Commit',
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

branchSchema.index({ repoId: 1, name: 1 }, { unique: true });

module.exports = mongoose.model('Branch', branchSchema);
