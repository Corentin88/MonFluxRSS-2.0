"use client";

import { useLayoutEffect, useRef } from "react";
import ArticleCard from "./ArticleCard";

export default function CompactArticleGrid({ articles, loading }) {
  const gridRef = useRef(null);

  useLayoutEffect(() => {
    const grid = gridRef.current;
    const items = [...grid.children];
    let frame = 0;

    function layout() {
      const style = getComputedStyle(grid);
      const columns = Number(style.getPropertyValue("--article-columns")) || 1;
      const gap = parseFloat(style.columnGap) || 20;
      const width = (grid.clientWidth - gap * (columns - 1)) / columns;
      grid.style.setProperty("--article-column-width", `${width}px`);
      grid.dataset.compact = "true";
      const bottoms = Array(columns).fill(0);

      // The next item always goes to the earliest available position. DOM order
      // (and therefore keyboard/screen-reader order) never changes. Ties go left.
      for (const item of items) {
        const column = bottoms.indexOf(Math.min(...bottoms));
        item.style.setProperty("--article-x", `${column * (width + gap)}px`);
        item.style.setProperty("--article-y", `${bottoms[column]}px`);
        bottoms[column] += item.offsetHeight + gap;
      }
      const height = `${Math.max(0, ...bottoms) - (items.length ? gap : 0)}px`;
      if (grid.style.height !== height) grid.style.height = height;
    }

    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(layout);
    });
    layout();
    observer.observe(grid);
    items.forEach(item => observer.observe(item));
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      delete grid.dataset.compact;
      grid.style.removeProperty("height");
      grid.style.removeProperty("--article-column-width");
      items.forEach(item => {
        item.style.removeProperty("--article-x");
        item.style.removeProperty("--article-y");
      });
    };
  }, [articles]);

  return (
    <ul ref={gridRef} className="article-grid" role="list" aria-label="Articles RSS" aria-busy={loading}>
      {articles.map(article => <li key={article.id ?? article["@id"] ?? article.link}><ArticleCard article={article} /></li>)}
    </ul>
  );
}
