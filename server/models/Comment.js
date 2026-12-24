const mongoose = require('mongoose');

const commentSchema = new mongoose.Schema(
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
    commitId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Commit',
      required: true,
    },
    authorName: {
      type: String,
      required: [true, 'Reviewer name is required'],
      trim: true,
      maxlength: 80,
    },
    authorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    lineNumber: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'lineNumber must be a positive integer',
      },
    },
    anchorText: {
      type: String,
      default: '',
      maxlength: 500,
    },
    body: {
      type: String,
      required: [true, 'Comment body is required'],
      trim: true,
      maxlength: 2000,
    },
    suggestedText: {
      type: String,
      default: null,
      maxlength: 1000,
    },
    status: {
      type: String,
      enum: ['open', 'resolved'],
      default: 'open',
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

commentSchema.index({ branchId: 1, status: 1, lineNumber: 1 });
commentSchema.index({ repoId: 1, createdAt: -1 });

module.exports = mongoose.model('Comment', commentSchema);
