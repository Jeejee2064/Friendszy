import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/supabase";

type Client = SupabaseClient<Database>;

export type PartnerReviewRow = Database["public"]["Tables"]["partner_reviews"]["Row"];

export async function listPartnerReviews(
  supabase: Client,
  listingId: string
): Promise<PartnerReviewRow[]> {
  const { data, error } = await supabase
    .from("partner_reviews")
    .select("*")
    .eq("listing_id", listingId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function createPartnerReview(
  supabase: Client,
  listingId: string,
  authorId: string,
  content: string,
  imageUrls: string[]
): Promise<PartnerReviewRow> {
  const { data, error } = await supabase
    .from("partner_reviews")
    .insert({ listing_id: listingId, author_id: authorId, content, image_urls: imageUrls })
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

export async function deletePartnerReview(supabase: Client, id: string) {
  const { error } = await supabase.from("partner_reviews").delete().eq("id", id);
  if (error) throw error;
}

export async function uploadPartnerReviewPhoto(
  supabase: Client,
  userId: string,
  blob: Blob
): Promise<string> {
  const path = `${userId}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage
    .from("partner-review-photos")
    .upload(path, blob, { contentType: "image/jpeg" });
  if (error) throw error;
  return supabase.storage.from("partner-review-photos").getPublicUrl(path).data.publicUrl;
}

export async function removePartnerReviewPhoto(supabase: Client, url: string) {
  const marker = "/partner-review-photos/";
  const index = url.indexOf(marker);
  if (index === -1) return;
  await supabase.storage
    .from("partner-review-photos")
    .remove([decodeURIComponent(url.slice(index + marker.length))]);
}
