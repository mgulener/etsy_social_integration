import { NextResponse } from "next/server";
import { requireAdminRequest } from "@/lib/auth/session";
import { getCurrentUserSettings } from "@/lib/repositories/userSettingsRepository";
import { generateInstagramCaptionWithAI } from "@/lib/instagram/aiCaption";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const unauthorized = await requireAdminRequest();
  if (unauthorized) return unauthorized;

  try {
    const body = await request.json().catch(() => ({}));
    const id = typeof body?.id === "string" ? body.id : "";

    if (!id) {
      return NextResponse.json({ error: "Missing queue item." }, { status: 400 });
    }

    const settings = await getCurrentUserSettings();

    if (!settings.aiCaptionsEnabled) {
      return NextResponse.json({ error: "AI captions are disabled. Enable them in Settings first." }, { status: 400 });
    }

    const { data: item, error } = await getSupabaseAdmin()
      .from("instagram_queue")
      .select("title, description, destination_url")
      .eq("id", id)
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to read Instagram queue item: ${error.message}`);
    }

    if (!item) {
      return NextResponse.json({ error: "Instagram queue item was not found." }, { status: 404 });
    }

    const caption = await generateInstagramCaptionWithAI({
      listing: {
        title: item.title,
        description: item.description,
        destinationUrl: item.destination_url
      },
      apiKey: settings.openaiApiKey,
      model: settings.openaiModel
    });

    return NextResponse.json({ caption });
  } catch {
    return NextResponse.json({ error: "AI caption could not be generated. Check your AI settings or try again; your draft is unchanged." }, { status: 502 });
  }
}
