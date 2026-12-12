import { NextRequest, NextResponse } from "next/server";
import { createStoryboard, storyboardRequestSchema } from "@/lib/story-engine";



export async function POST(request: NextRequest) {
  try {
    const payload: unknown = await request.json();
    const parsed = storyboardRequestSchema.safeParse(payload);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid project input", details: parsed.error.flatten() }, { status: 400 });
    }
    const plan = createStoryboard(parsed.data);
    return NextResponse.json({ ok: true, plan });
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON" }, { status: 400 });
  }
}
