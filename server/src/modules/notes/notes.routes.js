// @ts-check
import express from "express";
import { Note } from "../../models/Note.js";
import { authenticate } from "../../middleware/authenticate.js";
import { logger } from "../../config/logger.js";

/**
 * @typedef {import("express").Request} Request
 * @typedef {import("express").Response} Response
 * @typedef {import("express").NextFunction} NextFunction
 * @typedef {import("../../types/express.d.ts").AuthenticatedUserDoc} AuthenticatedUserDoc
 * @typedef {Request & { user: AuthenticatedUserDoc }} AuthenticatedRequest
 * @typedef {{
 *   userId?: import("mongoose").Types.ObjectId | string,
 *   category?: string,
 *   isPinned?: boolean,
 *   isArchived?: boolean,
 *   $or?: Array<{ [key: string]: { $regex: string, $options: string } | { $in: RegExp[] } }>
 * }} NoteQueryFilter
 */

const escapeRegex = (/** @type {string} */ str) =>
  str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** @param {string} content @returns {string[]} */
const imageTags = (content) => content.match(/<img\b[^>]*>/gi) ?? [];
/** @param {string} tag @returns {string | null} */
const imageSource = (tag) => {
  const match = tag.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
  return match ? match[1] ?? match[2] ?? match[3] : null;
};
/**
 * @param {string} storedContent
 * @param {string} updatedContent
 */
const hasDroppedStoredImages = (storedContent, updatedContent) => {
  const storedImages = imageTags(storedContent);
  const updatedImages = imageTags(updatedContent);
  if (storedImages.length > updatedImages.length) return true;
  const updatedSources = updatedImages.map(imageSource);
  return storedImages.some((image) => imageSource(image) !== null && !updatedSources.includes(imageSource(image)));
};
export const notesRouter = express.Router();

// Protect all note routes with authentication
notesRouter.use(authenticate);

/**
 * GET /api/v1/notes/analytics
 * Return account totals and a seven-day creation trend without loading note bodies.
 */
notesRouter.get("/analytics", async (req, res, next) => {
  const authReq = /** @type {AuthenticatedRequest} */ (req);
  try {
    const now = new Date();
    const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const startDate = new Date(todayStart);
    startDate.setUTCDate(startDate.getUTCDate() - 6);

    const [totalCount, pinnedCount, archivedCount, groupedDays] = await Promise.all([
      Note.countDocuments({ userId: authReq.user._id }),
      Note.countDocuments({ userId: authReq.user._id, isPinned: true }),
      Note.countDocuments({ userId: authReq.user._id, isArchived: true }),
      Note.aggregate([
        {
          $match: {
            userId: authReq.user._id,
            createdAt: { $gte: startDate, $lte: now },
          },
        },
        {
          $group: {
            _id: {
              $dateToString: {
                format: "%Y-%m-%d",
                date: "$createdAt",
                timezone: "UTC",
              },
            },
            notes: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);

    const countsByDate = new Map(groupedDays.map(({ _id, notes }) => [_id, notes]));
    const dailyCounts = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(startDate);
      date.setUTCDate(startDate.getUTCDate() + index);
      const dateKey = date.toISOString().slice(0, 10);
      return { date: dateKey, notes: countsByDate.get(dateKey) ?? 0 };
    });

    return res.status(200).json({
      success: true,
      statusCode: 200,
      data: {
        stats: {
          total: totalCount,
          pinned: pinnedCount,
          archived: archivedCount,
        },
        dailyCounts,
      },
    });
  } catch (error) {
    logger.error({ err: error, userId: authReq.user._id }, "Failed to fetch dashboard analytics");
    return next(error);
  }
});

/**
 * GET /api/v1/notes
 * Fetch all notes for the authenticated user, with optional filter by category or status
 */
notesRouter.get("/", async (req, res, next) => {
  const authReq = /** @type {AuthenticatedRequest} */ (req);
  try {
    const { category, isPinned, isArchived, search } = authReq.query;
    /** @type {NoteQueryFilter} */
    const filter = { userId: authReq.user._id };

    if (category && typeof category === "string") filter.category = category;
    if (isPinned !== undefined) filter.isPinned = isPinned === "true";
    if (isArchived !== undefined) filter.isArchived = isArchived === "true";
    if (search && typeof search === "string" && search.trim()) {
      const safeSearch = escapeRegex(search.trim());
      filter.$or = [
        { title: { $regex: safeSearch, $options: "i" } },
        { content: { $regex: safeSearch, $options: "i" } },
        { tags: { $in: [new RegExp(safeSearch, "i")] } },
      ];
    }

    const notes = await Note.find(filter).sort({ isPinned: -1, updatedAt: -1 });

    // Aggregate statistics for dashboard & charts
    const totalCount = await Note.countDocuments({ userId: authReq.user._id });
    const pinnedCount = await Note.countDocuments({ userId: authReq.user._id, isPinned: true });
    const archivedCount = await Note.countDocuments({ userId: authReq.user._id, isArchived: true });

    return res.status(200).json({
      success: true,
      statusCode: 200,
      data: {
        notes,
        stats: {
          total: totalCount,
          pinned: pinnedCount,
          archived: archivedCount,
        },
      },
    });
  } catch (error) {
    logger.error({ err: error, userId: authReq.user._id }, "Failed to fetch notes");
    return next(error);
  }
});

/**
 * GET /api/v1/notes/:id
 */
notesRouter.get("/:id", async (req, res, next) => {
  const authReq = /** @type {AuthenticatedRequest} */ (req);
  try {
    const note = await Note.findOne({ _id: authReq.params.id, userId: authReq.user._id });
    if (!note) {
      return res.status(404).json({
        success: false,
        statusCode: 404,
        message: "Note not found",
      });
    }

    return res.status(200).json({
      success: true,
      statusCode: 200,
      data: note,
    });
  } catch (error) {
    logger.error({ err: error, noteId: authReq.params.id }, "Failed to fetch single note");
    return next(error);
  }
});

/**
 * POST /api/v1/notes
 */
notesRouter.post("/", async (req, res, next) => {
  const authReq = /** @type {AuthenticatedRequest} */ (req);
  try {
    const { title, content, category, tags, isPinned, isArchived } = authReq.body;

    if (!title || typeof title !== "string" || !title.trim()) {
      return res.status(400).json({
        success: false,
        statusCode: 400,
        message: "Note title is required and must be a non-empty string",
      });
    }

    // Validate content is a string if supplied, or default to empty string
    if (content !== undefined && content !== null && typeof content !== "string") {
      return res.status(400).json({
        success: false,
        statusCode: 400,
        message: "Note content must be a string",
      });
    }

    const safeContent = typeof content === "string" ? content : "";

    const newNote = await Note.create({
      userId: authReq.user._id,
      title: title.trim(),
      content: safeContent,
      category: typeof category === "string" ? category : "General",
      tags: Array.isArray(tags) ? tags.filter((t) => typeof t === "string") : [],
      isPinned: Boolean(isPinned),
      isArchived: Boolean(isArchived),
    });

    logger.info({ noteId: newNote._id, userId: authReq.user._id }, "Note created in MongoDB");

    return res.status(201).json({
      success: true,
      statusCode: 201,
      message: "Note created successfully",
      data: newNote,
    });
  } catch (error) {
    logger.error({ err: error, userId: authReq.user._id }, "Failed to create note");
    return next(error);
  }
});

/**
 * PUT /api/v1/notes/:id
 */
notesRouter.put("/:id", async (req, res, next) => {
  const authReq = /** @type {AuthenticatedRequest} */ (req);
  try {
    const { title, content, contentFormatVersion, category, tags, isPinned, isArchived } = authReq.body;

    const note = await Note.findOne({ _id: authReq.params.id, userId: authReq.user._id });
    if (!note) {
      return res.status(404).json({
        success: false,
        statusCode: 404,
        message: "Note not found",
      });
    }

    if (title !== undefined) {
      if (typeof title !== "string" || !title.trim()) {
        return res.status(400).json({
          success: false,
          statusCode: 400,
          message: "Note title must be a non-empty string",
        });
      }
      note.title = title.trim();
    }

    // Explicitly validate content type - reject non-strings (e.g. numbers, objects, booleans)
    if (content !== undefined) {
      if (content === null) {
        if (contentFormatVersion !== 2 && hasDroppedStoredImages(note.content, "")) {
          return res.status(409).json({
            success: false,
            statusCode: 409,
            message: "This note contains images this editor cannot preserve. Reload it in the latest editor before saving content.",
          });
        }
        note.content = "";
      } else if (typeof content === "string") {
        if (contentFormatVersion !== 2 && hasDroppedStoredImages(note.content, content)) {
          return res.status(409).json({
            success: false,
            statusCode: 409,
            message: "This note contains images this editor cannot preserve. Reload it in the latest editor before saving content.",
          });
        }
        note.content = content;
      } else {
        return res.status(400).json({
          success: false,
          statusCode: 400,
          message: "Note content must be a string",
        });
      }
    }

    if (category !== undefined && typeof category === "string") note.category = category;
    if (Array.isArray(tags)) note.tags = tags.filter((t) => typeof t === "string");
    if (isPinned !== undefined) note.isPinned = Boolean(isPinned);
    if (isArchived !== undefined) note.isArchived = Boolean(isArchived);

    await note.save();

    logger.info({ noteId: note._id, userId: authReq.user._id }, "Note updated in MongoDB");

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: "Note updated successfully",
      data: note,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "VersionError") {
      return res.status(409).json({
        success: false,
        statusCode: 409,
        message: "This note changed while you were editing it. Reload the latest version before saving.",
      });
    }
    logger.error({ err: error, noteId: authReq.params.id }, "Failed to update note");
    return next(error);
  }
});

/**
 * DELETE /api/v1/notes/:id
 */
notesRouter.delete("/:id", async (req, res, next) => {
  const authReq = /** @type {AuthenticatedRequest} */ (req);
  try {
    const deleted = await Note.findOneAndDelete({ _id: authReq.params.id, userId: authReq.user._id });
    if (!deleted) {
      return res.status(404).json({
        success: false,
        statusCode: 404,
        message: "Note not found",
      });
    }

    logger.info({ noteId: authReq.params.id, userId: authReq.user._id }, "Note deleted from MongoDB");

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: "Note deleted successfully",
    });
  } catch (error) {
    logger.error({ err: error, noteId: authReq.params.id }, "Failed to delete note");
    return next(error);
  }
});
