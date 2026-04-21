import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Image } from '../models/image.model.js';
import { generateThumbnail, getImageDimensions } from '../utils/thumbnail.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Helper paths
const UPLOAD_DIR = path.join(process.cwd(), "uploads");
const THUMBNAIL_DIR = path.join(UPLOAD_DIR, "thumbnails");
// console.log("c", UPLOAD_DIR)
// console.log("c", THUMBNAIL_DIR)

/**
 * Upload Image
 */
export async function uploadImage(req, res, next) {
  try {
    if (req.fileValidationError) {
      return res.status(400).json({
        error: { message: req.fileValidationError }
      });
    }

    if (!req.file) {
      return res.status(400).json({
        error: { message: "No file uploaded" }
      });
    }

    const { filename, originalname, mimetype, size } = req.file;

    const filePath = path.join(UPLOAD_DIR, filename);
    // console.log(filePath)

    // dimensions
    const { width, height } = await getImageDimensions(filePath);

    // thumbnail
    const thumbnailFilename = await generateThumbnail(filename);

    // optional fields
    const { description = "", tags = "" } = req.body;

    const parsedTags = tags
      ? tags.split(",").map((t) => t.trim()).filter(Boolean)
      : [];

    const image = await Image.create({
      originalName: originalname,
      filename,
      mimetype,
      size,
      width,
      height,
      thumbnailFilename,
      description,
      tags: parsedTags
    });

    return res.status(201).json(image);
  } catch (error) {
    console.error("UPLOAD ERROR 👉", error)
    next(error);
  }
}

/**
 * List Images
 */
export async function listImages(req, res, next) {
  try {
    let {
      page = 1,
      limit = 10,
      search,
      mimetype,
      sortBy = "uploadDate",
      sortOrder = "desc"
    } = req.query;

    page = parseInt(page);
    limit = Math.min(parseInt(limit), 50);

    const query = {};

    if (search) {
      query.$text = { $search: search };
    }

    if (mimetype) {
      query.mimetype = mimetype;
    }

    const skip = (page - 1) * limit;

    const [data, total] = await Promise.all([
      Image.find(query)
        .sort({ [sortBy]: sortOrder === "asc" ? 1 : -1 })
        .skip(skip)
        .limit(limit),
      Image.countDocuments(query)
    ]);

    const pages = Math.ceil(total / limit);

    const totalSize = data.reduce((sum, img) => sum + img.size, 0);

    return res.status(200).json({
      data,
      meta: {
        total,
        page,
        limit,
        pages,
        totalSize
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get Image
 */
export async function getImage(req, res, next) {
  try {
    const image = await Image.findById(req.params.id);

    if (!image) {
      return res.status(404).json({
        error: { message: "Image not found" }
      });
    }

    return res.status(200).json(image);
  } catch (error) {
    next(error);
  }
}

/**
 * Download Image
 */
export async function downloadImage(req, res, next) {
  try {
    const image = await Image.findById(req.params.id);

    if (!image) {
      return res.status(404).json({
        error: { message: "Image not found" }
      });
    }

    const filePath = path.join(UPLOAD_DIR, image.filename);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({
        error: { message: "File not found" }
      });
    }

    res.setHeader("Content-Type", image.mimetype);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${image.originalName}"`
    );

    return res.sendFile(filePath);
  } catch (error) {
    next(error);
  }
}

/**
 * Download Thumbnail
 */
export async function downloadThumbnail(req, res, next) {
  try {
    const image = await Image.findById(req.params.id);

    if (!image) {
      return res.status(404).json({
        error: { message: "Image not found" }
      });
    }

    const thumbnailPath = path.join(
      THUMBNAIL_DIR,
      image.thumbnailFilename
    );

    if (!fs.existsSync(thumbnailPath)) {
      return res.status(404).json({
        error: { message: "File not found" }
      });
    }

    res.setHeader("Content-Type", "image/jpeg");

    return res.sendFile(thumbnailPath);
  } catch (error) {
    next(error);
  }
}

/**
 * Delete Image
 */
export async function deleteImage(req, res, next) {
  try {
    const image = await Image.findById(req.params.id);

    if (!image) {
      return res.status(404).json({
        error: { message: "Image not found" }
      });
    }

    const filePath = path.join(UPLOAD_DIR, image.filename);
    const thumbnailPath = path.join(
      THUMBNAIL_DIR,
      image.thumbnailFilename
    );

    // delete original
    try {
      fs.unlinkSync(filePath);
    } catch (err) {
      if (err.code !== "ENOENT") throw err;
    }

    // delete thumbnail
    try {
      fs.unlinkSync(thumbnailPath);
    } catch (err) {
      if (err.code !== "ENOENT") throw err;
    }

    await image.deleteOne();

    return res.status(204).send();
  } catch (error) {
    next(error);
  }
}