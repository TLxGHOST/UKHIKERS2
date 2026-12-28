import PageSkeleton from "../components/PageSkeleton";
import React, { useState, useEffect } from "react";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import BlogCard from "../components/blog/BlogCard";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

const BlogPage = () => {
  const [page,setPage] = useState(1);
  const [more,setMore] = useState(false);
  const [error,setError] = useState("");
  const [blogs, setBlogs] = useState([]);
  const [isScrolled, setIsScrolled] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 50);
    };

    window.addEventListener("scroll", handleScroll);

    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError("");
    const fetchBlogs = async () => {
      try {
        const res = await fetch(`${API}/blogs?page=${page}&limit=12`,{signal:controller.signal});
        if (!res.ok) throw Error("Could not load the blog page.");
        setMore(res.headers.get("X-Has-More") === "true");
        const data = await res.json();

        setBlogs(data.data || []);
      } catch (err) {
        if (!controller.signal.aborted) setError(err.message || "Could not load this page.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    fetchBlogs();
    return ()=>controller.abort();
  }, [page]);

  if (loading) {
    return (
      <div className="nature-page min-h-screen bg-[#0b100e] text-white">
        <Navbar isScrolled={isScrolled} />

        <div className="pt-20"><PageSkeleton label="Loading articles"/></div>

        <Footer />
      </div>
    );
  }

  return (
    <div className="nature-page min-h-screen bg-[#0b100e] text-white">
      <Navbar isScrolled={isScrolled} />

      <div className="max-w-7xl mx-auto px-4 py-20 grid md:grid-cols-2 lg:grid-cols-3 gap-8">
        {blogs.map((post) => (
          <BlogCard key={post._id} post={post} />
        ))}
      </div>

      {error && <p role="alert">{error}</p>}
      {!blogs.length && !error && <div className="trek-state"><h2>No trail articles here yet</h2><p>Field notes and trek guides appear here.</p><a href="/equipment">Explore treks</a></div>}
      {(page>1 || more) && <nav aria-label="Blog pages" className="flex justify-center gap-4 pb-8">
        <button disabled={page===1} onClick={()=>setPage(page-1)}>Previous</button>
        <span>Page {page}</span><button disabled={!more} onClick={()=>setPage(page+1)}>Next</button>
      </nav>}
      <Footer />
    </div>
  );
};

export default BlogPage;
