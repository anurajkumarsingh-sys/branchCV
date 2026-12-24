const mongoose = require('mongoose');

const resumeRepoSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    title: {
      type: String,
      required: [true, 'Repository title is required'],
      trim: true,
      maxlength: 120,
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500,
    },
    defaultBranchName: {
      type: String,
      default: 'main',
      trim: true,
      maxlength: 60,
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

resumeRepoSchema.index({ ownerId: 1, updatedAt: -1 });

module.exports = mongoose.model('ResumeRepo', resumeRepoSchema);
