"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BeforeAfterSlider } from "@/components/BeforeAfterSlider";
import { GardenPlanPanel } from "@/components/GardenPlanPanel";
import { ResultPanel } from "@/components/ResultPanel";
import { readRememberedBeforeImage, SAMPLE_BEFORE_IMAGE, takeUploadedFile } from "@/lib/beforeImage";
import { pollJob, PollTimeoutError, VisualiseUnavailableError } from "@/lib/pollJob";

const pageWidth =
  "mx-auto w-[min(100%-2rem,72rem)] sm:w-[min(100%-3rem,72rem)] lg:w-[min(100%-4rem,72rem)]";

const UPLOAD_MAX_EDGE = 1280; // max width or height of the uploaded image
const UPLOAD_JPEG_QUALITY = 0.8;// keep 80% quality

const tipImages = [
  "/images/tip_annual.png",
  "/images/tip_autumn_leaves.png",
  "/images/tip4_people.png",
  "/images/tip5_people.png",
  "/images/tip6_people.png",
  "/images/tip7_people.png",
  "/images/tip8_people.png",
  "/images/tip9_people.png",
  "/images/tip10_people.png",
  "/images/tip13_solar.png",
  "/images/tip14_gravel.png",
  "/images/tip15_people.jpeg",
];

function getRandomTipIndex(excludeIndex?: number) {
  if (tipImages.length <= 1) return 0;

  const allowedIndexes = Array.from({ length: tipImages.length }, (_, i) => i).filter(
    (n) => n !== excludeIndex,
  );

  const randomPos = Math.floor(Math.random() * allowedIndexes.length);

  return allowedIndexes[randomPos];
}

// Compress the image before uploading, to reduce bandwidth and speed up the visualisation.
async function prepareUpload(file: File) {
  const sourceUrl = URL.createObjectURL(file);

  try {
    const image = new Image();
    image.src = sourceUrl;
    // Wait for the image to load before drawing it to a canvas.
    await image.decode();

    // Scale the image down if it's larger than the maximum edge length, while preserving the aspect ratio.
    const scale = Math.min(1, UPLOAD_MAX_EDGE / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));

    const context = canvas.getContext("2d");
    if (!context) return file;

    // Fill the canvas with white before drawing the image, so that transparent areas become white.
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    // Draw the image to the canvas, scaled down if necessary.
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    // Convert the canvas to a JPEG blob, and only use it if it's smaller than the original file.
    const compressed = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/jpeg", UPLOAD_JPEG_QUALITY);
    });

    // If the compressed image is larger than the original, or if compression failed, return the original file.
    if (!compressed || compressed.type !== "image/jpeg" || compressed.size >= file.size) {
      return file;
    }

    // Return a new File object with the compressed image, so that the original file name
    //     and type are preserved.
    return new File([compressed], "garden.jpg", { type: compressed.type });

  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
}

async function startVisualisation(file: File) {
  const formData = new FormData();
  formData.append("image", await prepareUpload(file));

  const response = await fetch("/api/visualise", { method: "POST", body: formData });
  if (!response.ok) {
    const message = await response.text();
    if ([422, 429, 504].includes(response.status) && message) {
      throw new VisualiseUnavailableError(message);
    }
    throw new Error(`Visualisation request failed (${response.status})`);
  }

  const { imageJobId, textJobId } = await response.json();
  if (typeof imageJobId !== "string" || !imageJobId ||
      typeof textJobId !== "string" || !textJobId) {
    throw new Error("Visualisation response is missing job IDs.");
  }

  return { imageJobId, textJobId };
}

export function TransformedView() {
  const [jobIds, setJobIds] = useState<{ imageJobId: string; textJobId: string } | null>(null);
  const startRequest = useRef<Promise<{ imageJobId: string; textJobId: string }> | null>(null);

  const [result, setResult] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tipVisible, setTipVisible] = useState(false);
  const [tipsStarted, setTipsStarted] = useState(false);
  const [, setTextTips] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tipIndex, setTipIndex] = useState(() => getRandomTipIndex());
  const [beforeImage, setBeforeImage] = useState(SAMPLE_BEFORE_IMAGE);
  const [pageVisible, setPageVisible] = useState(false);
  const [resultFadedIn, setResultFadedIn] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const currentTipImage = tipImages[tipIndex];

  useEffect(() => {
    if (jobIds) return;

    // Reuse the request when React runs the effect again in Strict Mode.
    if (!startRequest.current) {
      const file = takeUploadedFile();
      startRequest.current = file
        ? startVisualisation(file)
        : Promise.reject(new VisualiseUnavailableError("Choose a photo to start a garden design."));
    }

    let ignore = false;
    void startRequest.current
      .then((startedJobIds) => {
        if (!ignore) setJobIds(startedJobIds);
      })
      .catch((submitError) => {
        if (ignore) return;
        console.error("Visualisation failed to start", submitError);
        setError(
          submitError instanceof VisualiseUnavailableError
            ? submitError.message
            : "Something went wrong. Please try again.",
        );
        setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [jobIds]);

  useEffect(() => {
    setBeforeImage(readRememberedBeforeImage());
  }, []);

  useEffect(() => {
    let secondFrame = 0;
    const firstFrame = window.requestAnimationFrame(() => {
      secondFrame = window.requestAnimationFrame(() => setPageVisible(true));
    });

    return () => {
      window.cancelAnimationFrame(firstFrame);
      window.cancelAnimationFrame(secondFrame);
    };
  }, []);

  // Show the result after two animation frames to avoid a flash of the result image
  // before the fade-in transition can start. This is especially noticeable in Safari.
  useEffect(() => {
    if (!result) {
      setResultFadedIn(false);
      return;
    }

    // Wait two animation frames before showing the result, so that the fade-in transition can start.
    let secondFrame = 0;
    const firstFrame = window.requestAnimationFrame(() => {
      secondFrame = window.requestAnimationFrame(() => setResultFadedIn(true));
    });

    return () => {
      window.cancelAnimationFrame(firstFrame);
      window.cancelAnimationFrame(secondFrame);
    };
  }, [result]);

  async function downloadResult() {
    if (!result) return;

    try {
      const response = await fetch(result);
      if (!response.ok) throw new Error(`Image request failed: ${response.status}`);

      const image = await response.blob();
      const extension =
        image.type === "image/png"
          ? "png"
          : image.type === "image/webp"
            ? "webp"
            : "jpg";
      const imageUrl = URL.createObjectURL(image);
      const link = document.createElement("a");
      link.href = imageUrl;
      link.download = `garden-design.${extension}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(imageUrl), 1000);
      setDownloadError(null);
    } catch (downloadFailure) {
      console.error("Image download failed", downloadFailure);
      setDownloadError("Unable to download the image. Please try again.");
    }
  }

  // Show tips after a delay, and swap the tip image every 7 seconds.
  useEffect(() => {
    if (!loading) {
      setTipsStarted(false);
      setTipVisible(false);
      return;
    }

    let intervalId: number | undefined;
    let swapTimeoutId: number | undefined;

    const startId = window.setTimeout(() => {
      setTipsStarted(true);
      setTipVisible(true);

      // show a different tip image every 7 seconds
      intervalId = window.setInterval(() => {
        setTipVisible(false);

        swapTimeoutId = window.setTimeout(() => {
          setTipIndex((prevIndex) => getRandomTipIndex(prevIndex));
          setTipVisible(true);
        }, 500); // 500ms fade in

      }, 7000);// swap tip image every 7 secs

    }, 3000);// tips starts 3 secs this loads

    return () => {
      window.clearTimeout(startId);

      if (intervalId) {
        window.clearInterval(intervalId);
      }

      if (swapTimeoutId) {
        window.clearTimeout(swapTimeoutId);
      }
    };
  }, [loading]);

  // Poll the jobs until they finish, and show the result when both jobs are done.
  useEffect(() => {
    if (!jobIds) return;

    const { imageJobId: imageId, textJobId: textId } = jobIds;

    // Ignore late results after leaving the page. Do not abort: pollJob
    // cancels the OpenAI job when its signal is aborted.
    let ignore = false;
    const pollController = new AbortController();

    setLoading(true);
    setResult(null);
    setTextTips(null);
    setError(null);

    // Poll both jobs (by IDS like imageId, textId) in parallel, 
    // and wait for both to finish. If either job fails, abort the other job.
    async function pollJobs() {
      try {
        await Promise.all([
          pollJob(imageId, { signal: pollController.signal }).then((output) => {
            if (!ignore) setResult(output);
          }),
          pollJob(textId, { signal: pollController.signal })
            .then((output) => {
              if (!ignore) setTextTips(output);
            })
            .catch((tipsError) => {
              console.error("Tips job failed", tipsError);
              if (!ignore && tipsError instanceof VisualiseUnavailableError) {
                setError(tipsError.message);
              }
            }),
        ]);
      } catch (pollError) {
        if (ignore) return;

        // The image job failed or timed out, so stop the tips job too.
        pollController.abort();
        console.error("Polling failed", pollError);
        setError(
          pollError instanceof PollTimeoutError || pollError instanceof VisualiseUnavailableError
            ? pollError.message
            : "Something went wrong. Please try again.",
        );
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    void pollJobs();

    return () => {
      ignore = true;
    };
  }, [jobIds]);

  return (
    <div
      className={`${pageWidth} transition-opacity duration-300 ${
        pageVisible ? "opacity-100" : "opacity-0"
      }`}
    >
      {error ? (
        <div className="mb-4 text-center font-inter text-sm leading-6 text-main-nav">
          <p role="alert">{error}</p>
          {!result && <Link href="/" className="underline">Choose a photo</Link>}
        </div>
      ) : null}
      {result ? (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <h2 className="page-title text-[#1f321d]">Brand new design for your garden</h2>
          </div>

          <div
            className={`result_wrapper grid items-start gap-6 transition-opacity duration-[1200ms] lg:grid-cols-[minmax(0,1.45fr)_minmax(18rem,0.85fr)] ${
              resultFadedIn ? "opacity-100" : "opacity-0"
            }`}
          >
            <div>
              <BeforeAfterSlider beforeSrc={beforeImage} afterSrc={result} />
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={downloadResult}
                  className="inline-flex items-center gap-2 rounded-full border border-[#c9c3b4] bg-white px-4 py-2 font-inter text-sm font-medium text-[#1f321d]"
                >
                  <svg
                    aria-hidden="true"
                    className="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.8"
                    viewBox="0 0 24 24"
                  >
                    <path d="M12 4v10" />
                    <path d="M8 10l4 4 4-4" />
                    <path d="M5 19h14" />
                  </svg>
                  Download Image
                </button>
                <Link
                  href="/"
                  className="inline-flex items-center gap-2 rounded-full border border-[#c9c3b4] bg-white px-4 py-2 font-inter text-sm font-medium text-[#1f321d]"
                >
                  Back to home
                </Link>
              </div>
              {downloadError ? (
                <p role="alert" className="mt-2 text-sm text-red-700">
                  {downloadError}
                </p>
              ) : null}
            </div>
            <GardenPlanPanel />
          </div>
        </>
      ) : (
        <div className="mx-auto w-full max-w-3xl">
          {loading && (
            <p role="status" className="mb-4 text-center font-inter text-sm text-main-nav">
              {jobIds ? "Creating your garden design…" : "Checking your photo…"}
            </p>
          )}
          <ResultPanel
            result={result}
            loading={loading}
            currentTipImage={currentTipImage}
            tipVisible={tipVisible}
            tipsStarted={tipsStarted}
            textTips={null}
          />
        </div>
      )}
    </div>
  );
}
