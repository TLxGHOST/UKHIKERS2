import { pageQuery, pageRows } from "../utils/pagination.js";
import { readCatalog, invalidateCatalog } from "../config/catalogCache.js";
import mongoose from "mongoose";
import Blog from "../models/Blog.js";

/* GET ALL BLOGS */
export const getBlogs = async (req, res) => {
  try {
    const { value: blogs, status } = await readCatalog(`list:${req.paging.page}:${req.paging.size}`, () => pageQuery(Blog.find().sort({_id:1}),req.paging));
    res.set("X-Catalog-Cache", status);

    res.json({
      success: true,
      data: pageRows(blogs,req.paging,res)
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch blogs"
    });
  }
};

/* GET SINGLE BLOG */
export const getBlogById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid blog id"
      });
    }

    const { value: blog, status } = await readCatalog("trek:" + id.toLowerCase(), () => Blog.findById(id));
    res.set("X-Catalog-Cache", status);

    if (!blog) {
      return res.status(404).json({
        success: false,
        message: "Blog not found"
      });
    }

    res.json({
      success: true,
      data: blog
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
};

/* CREATE BLOG */
export const createBlog = async (req, res) => {
  try {
    const blog = await Blog.create(req.body);
    await invalidateCatalog();

    res.status(201).json({
      success: true,
      data: blog
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to create blog"
    });
  }
};

/* UPDATE BLOG */
export const updateBlog = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid blog id"
      });
    }

    const updatedBlog = await Blog.findByIdAndUpdate(
      id,
      { $set: req.body },
      { new: true, runValidators: true }
    );

    if (!updatedBlog) {
      return res.status(404).json({
        success: false,
        message: "Blog not found"
      });
    }

    await invalidateCatalog();
    res.json({
      success: true,
      data: updatedBlog
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to update blog"
    });
  }
};

/* DELETE BLOG */
export const deleteBlog = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid blog id"
      });
    }

    await Blog.findByIdAndDelete(id);
    await invalidateCatalog();

    res.json({
      success: true,
      message: "Blog deleted successfully"
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to delete blog"
    });
  }
};