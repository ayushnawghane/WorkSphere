import { NextResponse } from "next/server";

/**
 * Runs a route's work and turns an unexpected failure into the JSON error
 * shape the screens expect, instead of Next's HTML error page.
 */
export async function orError(msg: string, work: () => Promise<NextResponse>): Promise<NextResponse> {
  try {
    return await work();
  } catch (error) {
    console.error(msg, error);
    return NextResponse.json({ msg }, { status: 500 });
  }
}
