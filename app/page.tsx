"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ImageUploadPanel } from "@/components/ImageUploadPanel";
import { ResultPanel } from "@/components/ResultPanel";
import { handoffBeforeImage, rememberBeforeImage, 
  handoffUploadedFile } from "@/lib/beforeImage";

export default function Visualizer()
{
    const router = useRouter();
    const [file, setFile] = useState<File | null>(null);
    const [beforeImgUrl, setBeforeImgUrl] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [leaving, setLeaving] = useState(false);

    // Create the preview URL in an effect. A URL made during render gets revoked
    // by Strict Mode's extra cleanup, so the photo never appears in development.
    useEffect(() => {
      if (!file) {
        setBeforeImgUrl(null);
        return;
      }

      const url = URL.createObjectURL(file);
      setBeforeImgUrl(url);
      return () => URL.revokeObjectURL(url);
    }, [file]);
  
    async function handleSubmit() {
      // setError(null);
  
      if (!file) return;
  
      // setSubmitting(true);
  
      // const formData = new FormData();
      // formData.append("image", file);
      // void rememberBeforeImage(file);

      try {
      //   // validate the image uploaded and 
      //   // Start the background jobs. This returns quickly with job ids.
      //   const response = await fetch("/api/visualise", {
      //     method: "POST",
      //     body: formData,
      //   });

      //   // if not ok, then we check the error message
      //   if (!response.ok) {
      //     const errorText = await response.text();
      //     console.error("Failure API call : ", response.status, errorText);
      //     setError(
      //       [422, 429, 504].includes(response.status)
      //         ? errorText
      //         : "Something went wrong. Please try again.",
      //     );
      //     setSubmitting(false);
      //     return;  
      //   }

      //   const { imageJobId, textJobId } = await response.json();

      //   if (!imageJobId || !textJobId) {
      //     setError("Something went wrong. Please try again.");
      //     setSubmitting(false);
      //     return;
      //   }

      //   setLeaving(true);
        window.setTimeout(() => {
          handoffBeforeImage(file);
          handoffUploadedFile(file);
          rememberBeforeImage(file);// store in the session storage.

          router.push(
            // `/transformed?image=${encodeURIComponent(imageJobId)}&tip js=${encodeURIComponent(textJobId)}`,
            `/transformed`,
          );
        }, 300);
      } catch (submitError) {
        console.error("Failure API call : ", submitError);
        setError("Something went wrong. Please try again.");
        setSubmitting(false);
      }
    }
  
    return (
        <div className={`transformation_wrapper mx-auto grid w-[min(100%-2rem,72rem)] flex-1 items-start gap-6 transition-opacity duration-300 sm:w-[min(100%-3rem,72rem)] md:grid-cols-2 lg:w-[min(100%-4rem,72rem)] ${leaving ? "opacity-0" : "opacity-100"}`}>
            <ImageUploadPanel
            beforeImgUrl={beforeImgUrl}
            file={file}
            loading={submitting}
            error={error}
            onFileChange={(newFile) => {
              setFile(newFile);
              setError(null);
            }}
            onSubmit={handleSubmit}
            />

            <ResultPanel
            result={null}
            loading={false}
            currentTipImage="/images/tip_annual.png"
            tipVisible={false}
            textTips={null}
            />
        </div>
    )

}
