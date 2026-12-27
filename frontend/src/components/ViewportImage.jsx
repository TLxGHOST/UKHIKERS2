import { photoUrl } from "../utils/photoUrl";
import { useCallback } from "react";

// Set loading before src so a responsive grid can keep every visible row eager.
export default function ViewportImage({ src, ...props }) {
  const attach = useCallback(image => {
    if (!image) return;
    image.loading = image.getBoundingClientRect().top >= window.innerHeight ? "lazy" : "eager";
    if (src) image.setAttribute("src", photoUrl(src));
    else image.removeAttribute("src");
  }, [src]);

  return <img {...props} ref={attach} />;
}
