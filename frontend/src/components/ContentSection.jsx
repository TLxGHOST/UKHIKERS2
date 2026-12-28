import { photoUrl } from "../utils/photoUrl";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Leaf } from "lucide-react";
import { Link } from "react-router-dom";

const ContentSection = ({ number, title, text, imagePosition, tag, imageUrl }) => {
  const sectionRef = useRef(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const node = sectionRef.current;
    if (!node) return undefined;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setIsVisible(true);
        observer.disconnect();
      }
    }, { threshold: 0.15 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const fallbackImages = { "01": "/assets/images/hiking-gear.webp", "02": "/assets/images/8.webp", "03": "/assets/images/5.webp" };
  const imageSrc = photoUrl(imageUrl) || fallbackImages[number] || "/assets/images/5.webp";

  return (
    <article ref={sectionRef} className={`nature-story ${imagePosition === "left" ? "nature-story--image-left" : ""} ${isVisible ? "nature-story--visible" : ""}`}>
      <div className="nature-story__copy">
        <div className="nature-story__eyebrow"><Leaf size={14} /> {tag}</div>
        <span className="nature-story__number" aria-hidden="true">{number}</span>
        <h2>{title}</h2>
        <p>{text}</p>
        <Link to="/equipment" className="nature-story__link">Find your trail <ArrowUpRight size={17} /></Link>
      </div>
      <div className="nature-story__visual">
        <img width={640} height={360} src={imageSrc} alt={title} loading="lazy" />
        <span className="nature-story__image-note">A LITTLE CLOSER TO NATURE <span>·</span> {number}</span>
      </div>
    </article>
  );
};

export default ContentSection;
