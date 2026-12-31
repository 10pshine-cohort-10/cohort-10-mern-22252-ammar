// @ts-check
import express from "express";
import { Note } from "../../models/Note.js";
import { authenticate, verifyAccessToken } from "../../middleware/authenticate.js";
import { logger } from "../../config/logger.js";
import { analyticsLimiter, analyticsUnauthLimiter } from "../../middleware/rateLimiter.js";

/**
 * @typedef {import("express").Request} Request
 * @typedef {import("express").Response} Response
 * @typedef {import("express").NextFunction} NextFunction
 * @typedef {import("../../types/express.d.ts").AuthenticatedUserDoc} AuthenticatedUserDoc
 * @typedef {Request & { user: AuthenticatedUserDoc }} AuthenticatedRequest
 * @typedef {{
 *   userId?: import("mongoose").Types.ObjectId | string,
 *   isPinned?: boolean,
 *   isArchived?: boolean
 * }} NoteQueryFilter
 */


/** @param {string} content */
/** @param {string} content @returns {string[]} */
const imageTags = (content) => {
  const tags = [];
  const openingTag = /<img\b/gi;
  let match;
  while ((match = openingTag.exec(content)) !== null) {
    let quote = null;
    let end = openingTag.lastIndex;
    for (; end < content.length; end++) {
      const character = content[end];
      if (quote) {
        if (character === quote) quote = null;
      } else if (character === '"' || character === "'") {
        quote = character;
      } else if (character === ">") {
        tags.push(content.slice(match.index, end + 1));
        openingTag.lastIndex = end + 1;
        break;
      }
    }
  }
  return tags;
};
/** @param {string} content */
const imageSourceCounts = (content) => {
  /** @type {Map<string | null, number>} */
  const counts = new Map();
  for (const tag of imageTags(content)) {
    const attributes = tag.slice(tag.indexOf("img") + 3).replace(/\/?>$/, "");
    let index = 0;
    let source = null;
    while (index < attributes.length) {
      while (/[\s/]/.test(attributes[index] ?? "")) index++;
      const nameStart = index;
      while (index < attributes.length && !/[\s=/>]/.test(attributes[index])) index++;
      if (nameStart === index) break;
      const name = attributes.slice(nameStart, index).toLowerCase();
      while (/\s/.test(attributes[index] ?? "")) index++;
      let value = null;
      if (attributes[index] === "=") {
        index++;
        while (/\s/.test(attributes[index] ?? "")) index++;
        const quote = attributes[index] === '"' || attributes[index] === "'" ? attributes[index++] : null;
        const valueStart = index;
        if (quote) {
          while (index < attributes.length && attributes[index] !== quote) index++;
          value = attributes.slice(valueStart, index);
          if (attributes[index] === quote) index++;
        } else {
          while (index < attributes.length && !/[\s>]/.test(attributes[index])) index++;
          value = attributes.slice(valueStart, index);
        }
      }
      if (name === "src") source = value;
    }
    counts.set(source, (counts.get(source) ?? 0) + 1);
  }
  return counts;
};
/** @param {string} content */
const hasUnsupportedDocumentFeatures = (content) =>
  /(?:<\/?(?:h[3-6]|img|u|mark|sup|sub|blockquote|pre|ul|ol|li|a|hr|table|thead|tbody|tr|td|th)\b|\bstyle\s*=)/i.test(content);
/**
 * @param {string} storedContent
 * @param {string} updatedContent
 */
const hasDroppedStoredImages = (storedContent, updatedContent) => {
  const storedImages = imageSourceCounts(storedContent);
  const updatedImages = imageSourceCounts(updatedContent);
  return [...storedImages].some(([source, count]) => (updatedImages.get(source) ?? 0) < count);
};
/**
 * Validate the JWT without querying the database before applying rate limits so:
 * - unauthenticated/expired-token requests use a separate budget and still return 401
 *   even when the authenticated analytics quota is exhausted;
 * - authenticated requests are bounded before `authenticate` queries the database.
 * @param {import("express").RequestHandler} authLimiter
 * @param {import("express").RequestHandler} unauthLimiter
 * @returns {import("express").RequestHandler}
 */
export const createAnalyticsRateLimiter = (authLimiter, unauthLimiter) => (req, res, next) => {
  const verification = verifyAccessToken(req);
  if ("statusCode" in verification) {
    return unauthLimiter(req, res, () =>
      res.status(verification.statusCode).json({
        success: false,
        statusCode: verification.statusCode,
        message: verification.message,
      })
    );
  }
  return authLimiter(req, res, next);
};

export const notesRouter = express.Router();

// Bound all analytics requests by auth state before database lookups run
notesRouter.use("/analytics", createAnalyticsRateLimiter(analyticsLimiter, analyticsUnauthLimiter));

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

    /** @type {Array<{ _id: string, notes: number }>} */
    const analyticsDays = groupedDays;
    const countsByDate = new Map(analyticsDays.map(({ _id, notes }) => [_id, notes]));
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

    if (isPinned !== undefined) filter.isPinned = isPinned === "true";
    if (isArchived !== undefined) filter.isArchived = isArchived === "true";

    const candidateNotes = await Note.find(filter).sort({ isPinned: -1, updatedAt: -1 });

    const normalizedCategory = typeof category === "string" && category ? category : null;
    const normalizedSearch =
      typeof search === "string" && search.trim() ? search.trim().toLowerCase() : null;

    const notes = candidateNotes.filter((note) => {
      if (normalizedCategory && note.category !== normalizedCategory) {
        return false;
      }
      if (normalizedSearch) {
        const titleMatch = note.title.toLowerCase().includes(normalizedSearch);
        const contentMatch = note.content.toLowerCase().includes(normalizedSearch);
        const tagMatch = Array.isArray(note.tags)
          ? note.tags.some((tag) => tag.toLowerCase().includes(normalizedSearch))
          : false;
        return titleMatch || contentMatch || tagMatch;
      }
      return true;
    });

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
    const { title, content, contentFormatVersion, expectedVersion, category, tags, isPinned, isArchived } = authReq.body;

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

    // Full-body replacements require the revision loaded by the editor.
    if (content !== undefined) {
      if (!Number.isInteger(expectedVersion) || expectedVersion !== note.__v) {
        return res.status(409).json({
          success: false,
          statusCode: 409,
          message: "This note changed since you opened it. Reload the latest version before saving.",
        });
      }
      if (contentFormatVersion !== 2 && hasUnsupportedDocumentFeatures(note.content)) {
        return res.status(409).json({
          success: false,
          statusCode: 409,
          message: "This note uses formatting this editor cannot preserve. Reload it in the latest editor before saving content.",
        });
      }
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
