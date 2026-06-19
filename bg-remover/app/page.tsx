"use client";

import { useCallback, useRef, useState } from "react";

// 处理状态：idle=空闲, loading=处理中, done=完成, error=出错
type Status = "idle" | "loading" | "done" | "error";

export default function Home() {
  // 原图的 Data URL（用于在页面上预览）
  const [originalImage, setOriginalImage] = useState<string | null>(null);
  // 去背景后的 Blob URL（用于预览和下载）
  const [processedImage, setProcessedImage] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  // 拖拽悬停时高亮上传区
  const [isDragging, setIsDragging] = useState(false);
  // 处理进度提示（首次运行会下载 AI 模型，可能较慢）
  const [progressText, setProgressText] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const processedUrlRef = useRef<string | null>(null);

  // 释放旧的 Blob URL，避免内存泄漏
  const revokeProcessedUrl = useCallback(() => {
    if (processedUrlRef.current) {
      URL.revokeObjectURL(processedUrlRef.current);
      processedUrlRef.current = null;
    }
  }, []);

  // 核心：读取文件 → 显示原图 → 调用 AI 去背景
  const handleImageUpload = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      alert("请选择图片文件（JPG、PNG、WebP 等）");
      return;
    }

    revokeProcessedUrl();
    setProcessedImage(null);
    setStatus("loading");
    setProgressText("正在读取图片…");

    // 用 FileReader 把文件转成 Data URL，方便 <img> 直接显示
    const reader = new FileReader();
    reader.onload = (e) => {
      setOriginalImage(e.target?.result as string);
    };
    reader.readAsDataURL(file);

    try {
      // 动态导入：该库依赖 WebAssembly，只能在浏览器端运行
      const { removeBackground } = await import("@imgly/background-removal");

      setProgressText("正在移除背景，首次使用需下载模型，请稍候…");

      const blob = await removeBackground(file, {
        progress: (key, current, total) => {
          if (total > 0) {
            const percent = Math.round((current / total) * 100);
            setProgressText(`正在加载资源 ${key}：${percent}%`);
          }
        },
      });

      const url = URL.createObjectURL(blob);
      processedUrlRef.current = url;
      setProcessedImage(url);
      setStatus("done");
      setProgressText("");
    } catch (error) {
      console.error("处理图片时出错：", error);
      setStatus("error");
      setProgressText("");
      alert("处理失败，请换一张图片重试");
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleImageUpload(file);
    // 清空 input，允许重复选择同一文件
    e.target.value = "";
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleImageUpload(file);
  };

  const handleDownload = () => {
    if (!processedImage) return;
    const link = document.createElement("a");
    link.href = processedImage;
    link.download = "no-bg.png";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleReset = () => {
    revokeProcessedUrl();
    setOriginalImage(null);
    setProcessedImage(null);
    setStatus("idle");
    setProgressText("");
  };

  const isLoading = status === "loading";
  const showResults = originalImage || processedImage;

  return (
    <div className="min-h-screen bg-[#fbfbfd] text-[#1d1d1f]">
      {/* 顶部导航栏 — 苹果风格：简洁、留白 */}
      <header className="sticky top-0 z-10 border-b border-black/5 bg-[#fbfbfd]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-12 max-w-5xl items-center justify-between px-6">
          <span className="text-sm font-semibold tracking-tight">BgRemover</span>
          {showResults && (
            <button
              onClick={handleReset}
              className="text-sm text-[#0066cc] transition hover:text-[#0077ed]"
            >
              重新开始
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-16 md:py-24">
        {/* 标题区 */}
        <section className="mb-12 text-center">
          <h1 className="text-4xl font-semibold tracking-tight md:text-5xl">
            图片背景移除
          </h1>
          <p className="mt-4 text-lg text-[#86868b]">
            拖拽或点击上传，AI 在本地浏览器中处理，图片不会上传到服务器
          </p>
        </section>

        {/* 上传区域 */}
        <section
          role="button"
          tabIndex={0}
          aria-label="上传图片"
          className={[
            "mx-auto max-w-2xl cursor-pointer rounded-3xl border-2 border-dashed p-12 text-center transition-all duration-300",
            isDragging
              ? "border-[#0066cc] bg-[#0066cc]/5 scale-[1.01]"
              : "border-[#d2d2d7] bg-white hover:border-[#86868b] hover:shadow-lg",
            isLoading ? "pointer-events-none" : "",
          ].join(" ")}
          onClick={() => !isLoading && fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") fileInputRef.current?.click();
          }}
          onDrop={handleDrop}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
        >
          {isLoading ? (
            <div className="flex flex-col items-center gap-4">
              {/* 旋转加载环 */}
              <div className="h-10 w-10 animate-spin rounded-full border-[3px] border-[#d2d2d7] border-t-[#1d1d1f]" />
              <p className="text-base font-medium">正在处理中…</p>
              {progressText && (
                <p className="max-w-sm text-sm text-[#86868b]">{progressText}</p>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3">
              {/* 上传图标 */}
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#f5f5f7]">
                <svg
                  className="h-7 w-7 text-[#86868b]"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={1.5}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"
                  />
                </svg>
              </div>
              <p className="text-lg font-medium">将图片拖放到此处</p>
              <p className="text-sm text-[#86868b]">或点击选择文件 · 支持 JPG、PNG、WebP</p>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileSelect}
          />
        </section>

        {/* 原图 vs 去背景图 — 并排对比 */}
        {showResults && (
          <section className="mt-16 grid gap-6 md:grid-cols-2">
            {/* 原图卡片 */}
            <div className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-black/5">
              <div className="border-b border-black/5 px-5 py-3">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#86868b]">
                  原图
                </h2>
              </div>
              <div className="p-5">
                {originalImage ? (
                  <img
                    src={originalImage}
                    alt="原图"
                    className="mx-auto max-h-80 w-auto rounded-xl object-contain"
                  />
                ) : (
                  <div className="flex h-48 items-center justify-center rounded-xl bg-[#f5f5f7] text-[#86868b]">
                    等待上传
                  </div>
                )}
              </div>
            </div>

            {/* 去背景结果卡片 — 棋盘格背景便于查看透明区域 */}
            <div className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-black/5">
              <div className="border-b border-black/5 px-5 py-3">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#86868b]">
                  去除背景后
                </h2>
              </div>
              <div className="p-5">
                {processedImage ? (
                  <div
                    className="flex items-center justify-center rounded-xl p-4"
                    style={{
                      backgroundImage:
                        "linear-gradient(45deg, #e8e8ed 25%, transparent 25%), linear-gradient(-45deg, #e8e8ed 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e8e8ed 75%), linear-gradient(-45deg, transparent 75%, #e8e8ed 75%)",
                      backgroundSize: "16px 16px",
                      backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0",
                      backgroundColor: "#f5f5f7",
                    }}
                  >
                    <img
                      src={processedImage}
                      alt="去背景后的图片"
                      className="max-h-80 w-auto rounded-lg object-contain"
                    />
                  </div>
                ) : (
                  <div className="flex h-48 items-center justify-center rounded-xl bg-[#f5f5f7] text-[#86868b]">
                    {isLoading ? "处理中…" : "等待处理"}
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* 下载按钮 — 苹果风格圆角胶囊按钮 */}
        {processedImage && (
          <div className="mt-10 flex justify-center">
            <button
              onClick={handleDownload}
              className="rounded-full bg-[#0071e3] px-8 py-3 text-base font-medium text-white transition hover:bg-[#0077ed] active:scale-[0.98]"
            >
              下载 PNG 图片
            </button>
          </div>
        )}
      </main>

      {/* 页脚说明 */}
      <footer className="border-t border-black/5 py-8 text-center text-xs text-[#86868b]">
        基于 @imgly/background-removal · 所有处理均在本地浏览器完成
      </footer>
    </div>
  );
}
