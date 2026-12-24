const mongoose = require('mongoose');

const shareLinkSchema = new mongoose.Schema(
  {
    token: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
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
    role: {
      type: String,
      enum: ['view', 'reviewer'],
      required: true,
      default: 'view',
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    isRevoked: {
      type: Boolean,
      default: false,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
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

shareLinkSchema.index({ repoId: 1, isRevoked: 1, expiresAt: 1 });

module.exports = mongoose.model('ShareLink', shareLinkSchema);
