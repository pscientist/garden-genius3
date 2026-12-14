"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ImageUploadPanel } from "@/components/ImageUploadPanel";
import { ResultPanel } from "@/components/ResultPanel";
import { handoffBeforeImage, handoffUploadedFile, rememberBeforeImage } from "@/lib/beforeImage";

export default function Visualizer()
{
    const router = useRouter();
    const [file, setFile] = useState<File | null>(null);
    const [beforeImgUrl, setBeforeImgUrl] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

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
  
    function handleSubmit() {
      if (!file || submitting) return;

      setError(null);
      setSubmitting(true);

      try {
        handoffBeforeImage(file);
        handoffUploadedFile(file);
        void rememberBeforeImage(file);
        router.push("/transformed");
      } catch (submitError) {
        console.error("Photo handoff failed", submitError);
        setError("Something went wrong. Please try again.");
        setSubmitting(false);
      }
    }

    return (
        <div className="transformation_wrapper mx-auto grid w-[min(100%-2rem,72rem)] flex-1 items-start gap-6 sm:w-[min(100%-3rem,72rem)] md:grid-cols-2 lg:w-[min(100%-4rem,72rem)]">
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
