import { NextResponse } from "next/server";
import { notFound, route } from "@/lib/api";
import { requireOwner } from "@/lib/owner-scope";
import { User } from "@/models/User";

export const GET = route(async () => {
  const user = await User.findById(requireOwner()).lean();
  if (!user) throw notFound("user");
  return NextResponse.json({ username: user.username, avatar_url: user.avatar_url });
});
