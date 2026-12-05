import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  buildStorageObjectPath,
  inferMediaTypeFromMime,
  MAX_IMAGE_SIZE_BYTES,
  MAX_VIDEO_SIZE_BYTES,
} from "@/lib/storage";
import { createSignedMediaUploadUrl } from "@/lib/storage.server";
import { signedUploadRequestSchema } from "@/lib/validations/media";

export async function POST(request: Request) {
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const parsed = signedUploadRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid request" },
        { status: 400 }
      );
    }

    const { fileName, mimeType, fileSize } = parsed.data;
    const mediaType = inferMediaTypeFromMime(mimeType);

    if (!mediaType) {
      return NextResponse.json(
        {
          error:
            "Unsupported file format. Allowed: JPG, PNG, WebP, MP4, WebM.",
        },
        { status: 400 }
      );
    }

    const maxBytes =
      mediaType === "photo" ? MAX_IMAGE_SIZE_BYTES : MAX_VIDEO_SIZE_BYTES;
    if (fileSize > maxBytes) {
      return NextResponse.json(
        {
          error:
            mediaType === "photo"
              ? "Images must be under 15 MB."
              : "Videos must be under 100 MB.",
        },
        { status: 400 }
      );
    }

    const objectPath = buildStorageObjectPath(user.id, fileName, mediaType);
    const signed = await createSignedMediaUploadUrl(objectPath);

    return NextResponse.json({
      ...signed,
      mediaType,
    });
  } catch (error) {
    console.error("Signed upload URL error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not initialize upload",
      },
      { status: 500 }
    );
  }
}
