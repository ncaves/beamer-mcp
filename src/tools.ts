/**
 * Declarative catalog of the Beamer API, one MCP tool per endpoint.
 *
 * Each tool declares which of its arguments go in the path, the query string
 * or the JSON body. The server turns this table into MCP tools.
 */
import { z, type ZodRawShape, type ZodTypeAny } from "zod";
import type { HttpMethod } from "./beamer.js";

export interface ToolDef {
  name: string;
  title: string;
  description: string;
  method: HttpMethod;
  path: string; // e.g. /posts/{postId}
  pathParams?: Record<string, ZodTypeAny>;
  query?: ZodRawShape;
  body?: ZodRawShape;
  /** Wrap body args as a JSON object (default) */
  write: boolean;
  destructive?: boolean;
  idempotent?: boolean;
}

/* ------------------------------------------------------------------ */
/* Reusable field definitions                                          */
/* ------------------------------------------------------------------ */

const id = (what: string) => z.number().int().positive().describe(`Numeric ID of the ${what}.`);
const isoDate = (d: string) => z.string().describe(`${d} ISO-8601 date/time, e.g. 2026-01-31T00:00:00Z.`);
const lang = z.string().length(2).describe("ISO-639 two-letter language code, e.g. 'en' or 'es'.");
const page = z.number().int().min(0).describe("Page number, combined with maxResults for pagination.");
const max10 = z.number().int().min(1).max(10).describe("Maximum number of results (1-10).");
const max100 = z.number().int().min(1).max(100).describe("Maximum number of results (1-100, default 10).");
const plan = (p: string) => ` (Beamer ${p} plan and up)`;

const viewerIdentity = {
  userFirstName: z.string().describe("First name of the viewing user (used for Beamer Analytics)."),
  userLastName: z.string().describe("Last name of the viewing user (used for Beamer Analytics)."),
  userEmail: z.string().describe("Email of the viewing user (used for Beamer Analytics)."),
  userId: z.string().describe("Your ID for the viewing user (used for Beamer Analytics)."),
};

const endUserAuthor = {
  userId: z.string().describe("Your ID for the end user performing the action."),
  userEmail: z.string().describe("Email of the end user."),
  userFirstname: z.string().describe("First name of the end user."),
  userLastname: z.string().describe("Last name of the end user."),
};

const segmentation = {
  filter: z.string().describe("Only posts matching this segmentation filter" + plan("Pro")),
  forceFilter: z.string().describe("Only posts that match this filter exactly" + plan("Pro")),
  filterUrl: z.string().describe("Only posts targeted to this URL" + plan("Pro")),
};

const reactionEnum = z.enum(["positive", "neutral", "negative"]);

const postBody: ZodRawShape = {
  title: z.array(z.string()).describe("Post title, one entry per translation (same order as `language`)."),
  content: z.array(z.string()).describe("Post content (HTML allowed), one entry per translation."),
  category: z
    .string()
    .describe("Category; several separated by ';'. Built-ins: new, improvement, fix, comingsoon, announcement, other."),
  publish: z.boolean().describe("true to publish, false to save as draft."),
  archive: z.boolean().describe("Archive the post."),
  pinned: z.boolean().describe("Pin the post to the top of the feed" + plan("Starter")),
  showInWidget: z.boolean().describe("Show in the embedded widget feed."),
  showInStandalone: z.boolean().describe("Show in the standalone feed."),
  boostedAnnouncement: z
    .enum(["top-bar", "popup", "snippet", "tooltip"])
    .describe("Boosted announcement type (requires the Boosted Announcements add-on)."),
  fixedBoostedAnnouncement: z.boolean().describe("Show as a fixed top-bar announcement."),
  linkUrl: z.array(z.string()).describe("Call-to-action URL, one per translation."),
  linkText: z.array(z.string()).describe("Call-to-action text, one per translation."),
  linksInNewWindow: z.boolean().describe("Open links in a new tab."),
  date: isoDate("Publication").describe("Publication date (ISO-8601). Future dates schedule the post" + plan("Starter")),
  dueDate: isoDate("Expiration").describe("Expiration date (ISO-8601)" + plan("Starter")),
  language: z.array(z.string()).describe("ISO-639 code per translation, e.g. ['en','es']" + plan("Starter")),
  filter: z.string().describe("Segmentation filter(s)" + plan("Pro")),
  filterUserId: z.string().describe("User IDs allowed to see the post, separated by ';'" + plan("Scale")),
  filterUrl: z.string().describe("URLs where the post is shown, separated by ';' ('*' wildcard)" + plan("Pro")),
  enableFeedback: z.boolean().describe("Allow comments/feedback" + plan("Pro")),
  enableReactions: z.boolean().describe("Allow reactions" + plan("Pro")),
  enableSocialShare: z.boolean().describe("Show social share buttons."),
  sendPushNotification: z.boolean().describe("Send a web push notification to subscribers" + plan("Pro")),
  userEmail: z.string().describe("Email of the Beamer team member authoring the post."),
};

const featureRequestBody: ZodRawShape = {
  title: z.array(z.string()).describe("Title, one entry per translation."),
  content: z.array(z.string()).describe("Content, one entry per translation."),
  visible: z.boolean().describe("Whether the request is visible on the public roadmap/feed."),
  category: z.string().describe("Category."),
  status: z.string().describe("Status (as configured in your Beamer account, e.g. 'under review', 'planned')."),
  notes: z.string().describe("Internal note (not public)."),
  filters: z.string().describe("Segmentation filters."),
  votesCount: z.number().int().min(0).describe("Initial number of votes."),
  date: isoDate("Publication").describe("Publication date (ISO-8601)" + plan("Starter")),
  language: z.array(z.string()).describe("ISO-639 code per translation" + plan("Starter")),
  internalUserEmail: z
    .string()
    .describe("Email of the team member creating it. Required unless an end user (userId/userEmail/...) is given."),
  ...endUserAuthor,
};

const userBody: ZodRawShape = {
  userId: z.string().describe("Your unique ID for the user."),
  userEmail: z.string().describe("Email."),
  userFirstName: z.string().describe("First name."),
  userLastName: z.string().describe("Last name."),
  filter: z.string().describe("Segmentation filter(s) for the user."),
  language: lang,
  ip: z.string().describe("IP address."),
  browser: z.string().describe("Browser."),
  os: z.string().describe("Operating system."),
  city: z.string().describe("City."),
  country: z.string().describe("Country."),
  latitude: z.string().describe("Latitude."),
  longitude: z.string().describe("Longitude."),
};

const roleEnum = z.enum(["admin", "manager", "writer", "designer", "reader", "billing"]);

/* ------------------------------------------------------------------ */
/* Tools                                                               */
/* ------------------------------------------------------------------ */

export const TOOLS: ToolDef[] = [
  /* ---------- Account / feed ---------- */
  {
    name: "beamer_ping",
    title: "Verify API key",
    description: "Check that the Beamer API key works. Returns the product name of the Beamer account.",
    method: "POST",
    path: "/ping",
    write: false,
    idempotent: true,
  },
  {
    name: "beamer_get_feed_url",
    title: "Get standalone feed URL",
    description: "Get the URL of the standalone Beamer feed (changelog page), optionally personalised for a user.",
    method: "GET",
    path: "/url",
    write: false,
    query: {
      language: lang.describe("Feed language" + plan("Starter")),
      filterByUrl: z.boolean().describe("Apply URL filtering" + plan("Pro")),
      filter: segmentation.filter,
      forceFilter: segmentation.forceFilter,
      theme: z.string().describe("CSS theme class" + plan("Pro")),
      ...viewerIdentity,
    },
  },

  /* ---------- Posts ---------- */
  {
    name: "beamer_list_posts",
    title: "List posts",
    description:
      "List Beamer posts (changelog / announcements). Filter by date, category, language, published/draft, archived or expired. Max 10 per page; use `page` to paginate. Set saveViews=false to avoid counting views in Analytics.",
    method: "GET",
    path: "/posts",
    write: false,
    query: {
      ...segmentation,
      dateFrom: isoDate("Only posts published after this"),
      dateTo: isoDate("Only posts published before this (default: now)."),
      language: lang.describe("Only posts with a translation in this language."),
      category: z.string().describe("Only posts in this category."),
      published: z.boolean().describe("true = only published, false = only drafts; omit for both."),
      archived: z.boolean().describe("true = only archived, false = only not archived; omit for both."),
      expired: z.boolean().describe("true = only expired, false = only active" + plan("Starter")),
      filterByUserId: z.boolean().describe("Include single-user posts for `userId`" + plan("Scale")),
      traceableLinks: z.boolean().describe("Convert links to traceable links (default false)."),
      ignoreRequestDetails: z.boolean().describe("Ignore IP/browser/geolocation of this request (default false)."),
      saveViews: z.boolean().describe("Register views in Analytics (default true). Use false for admin/reporting reads."),
      ignoreFilters: z.boolean().describe("Ignore segmentation (key needs the 'Read posts (ignore filters)' permission)."),
      maxResults: max10,
      page,
      ...viewerIdentity,
    },
  },
  {
    name: "beamer_count_posts",
    title: "Count posts",
    description: "Count Beamer posts matching the same filters as beamer_list_posts.",
    method: "GET",
    path: "/posts/count",
    write: false,
    query: {
      ...segmentation,
      dateFrom: isoDate("Only posts published after this"),
      dateTo: isoDate("Only posts published before this (default: now)."),
      language: lang,
      category: z.string().describe("Category."),
      published: z.boolean().describe("true = published, false = drafts."),
      archived: z.boolean().describe("Archived filter."),
      expired: z.boolean().describe("Expired filter" + plan("Starter")),
      filterByUserId: z.boolean().describe("Include single-user posts for `userId`" + plan("Scale")),
      userId: z.string().describe("User ID used with filterByUserId."),
      ignoreFilters: z.boolean().describe("Ignore segmentation (needs permission)."),
    },
  },
  {
    name: "beamer_get_post",
    title: "Get post",
    description: "Get one Beamer post by ID, with all its translations and stats (views, clicks, reactions).",
    method: "GET",
    path: "/posts/{postId}",
    write: false,
    pathParams: { postId: id("post") },
    query: {
      language: lang,
      traceableLinks: z.boolean().describe("Convert links to traceable links."),
      ignoreRequestDetails: z.boolean().describe("Ignore IP/browser/geolocation of this request."),
      ...viewerIdentity,
    },
  },
  {
    name: "beamer_create_post",
    title: "Create post",
    description:
      "Create a Beamer post (changelog entry / announcement). `title`, `content` and `language` are parallel arrays, one entry per translation. Set publish=false to create a draft.",
    method: "POST",
    path: "/posts",
    write: true,
    body: postBody,
  },
  {
    name: "beamer_update_post",
    title: "Update post",
    description: "Update a Beamer post. Only the fields you send are changed.",
    method: "PUT",
    path: "/posts/{postId}",
    write: true,
    idempotent: true,
    pathParams: { postId: id("post") },
    body: postBody,
  },
  {
    name: "beamer_delete_post",
    title: "Delete post",
    description: "Permanently delete a Beamer post. Cannot be undone; consider archiving instead (beamer_update_post with archive=true).",
    method: "DELETE",
    path: "/posts/{postId}",
    write: true,
    destructive: true,
    pathParams: { postId: id("post") },
  },
  {
    name: "beamer_list_post_comments",
    title: "List post comments",
    description: "List comments (feedback) left by users on a post. Max 10 per page.",
    method: "GET",
    path: "/posts/{postId}/comments",
    write: false,
    pathParams: { postId: id("post") },
    query: {
      dateFrom: isoDate("Only comments after this"),
      dateTo: isoDate("Only comments before this (default: now)."),
      language: lang,
      search: z.string().describe("Only comments containing this text."),
      maxResults: max10,
      page,
    },
  },
  {
    name: "beamer_count_post_comments",
    title: "Count post comments",
    description: "Count comments on a post.",
    method: "GET",
    path: "/posts/{postId}/comments/count",
    write: false,
    pathParams: { postId: id("post") },
    query: {
      dateFrom: isoDate("Only comments after this"),
      dateTo: isoDate("Only comments before this (default: now)."),
      language: lang,
      search: z.string().describe("Only comments containing this text."),
    },
  },
  {
    name: "beamer_get_post_comment",
    title: "Get post comment",
    description: "Get one comment on a post.",
    method: "GET",
    path: "/posts/{postId}/comments/{commentId}",
    write: false,
    pathParams: { postId: id("post"), commentId: id("comment") },
  },
  {
    name: "beamer_create_post_comment",
    title: "Create post comment",
    description: "Add a comment to a post on behalf of an end user.",
    method: "POST",
    path: "/posts/{postId}/comments",
    write: true,
    pathParams: { postId: id("post") },
    body: { text: z.string().describe("Comment text."), ...endUserAuthor },
  },
  {
    name: "beamer_delete_post_comment",
    title: "Delete post comment",
    description: "Permanently delete a comment on a post.",
    method: "DELETE",
    path: "/posts/{postId}/comments/{commentId}",
    write: true,
    destructive: true,
    pathParams: { postId: id("post"), commentId: id("comment") },
  },
  {
    name: "beamer_list_post_reactions",
    title: "List post reactions",
    description: "List reactions (positive / neutral / negative) on a post. Max 10 per page.",
    method: "GET",
    path: "/posts/{postId}/reactions",
    write: false,
    pathParams: { postId: id("post") },
    query: {
      dateFrom: isoDate("Only reactions after this"),
      dateTo: isoDate("Only reactions before this (default: now)."),
      reaction: reactionEnum.describe("Only this reaction type."),
      maxResults: max10,
      page,
    },
  },
  {
    name: "beamer_count_post_reactions",
    title: "Count post reactions",
    description: "Count reactions on a post, optionally of one type.",
    method: "GET",
    path: "/posts/{postId}/reactions/count",
    write: false,
    pathParams: { postId: id("post") },
    query: {
      dateFrom: isoDate("Only reactions after this"),
      dateTo: isoDate("Only reactions before this (default: now)."),
      reaction: reactionEnum.describe("Only this reaction type."),
    },
  },
  {
    name: "beamer_get_post_reaction",
    title: "Get post reaction",
    description: "Get one reaction on a post.",
    method: "GET",
    path: "/posts/{postId}/reactions/{reactionId}",
    write: false,
    pathParams: { postId: id("post"), reactionId: id("reaction") },
  },
  {
    name: "beamer_create_post_reaction",
    title: "Create post reaction",
    description: "Register a reaction to a post on behalf of an end user.",
    method: "POST",
    path: "/posts/{postId}/reactions",
    write: true,
    pathParams: { postId: id("post") },
    body: { reaction: reactionEnum.describe("Reaction type."), ...endUserAuthor },
  },
  {
    name: "beamer_delete_post_reaction",
    title: "Delete post reaction",
    description: "Permanently delete a reaction on a post.",
    method: "DELETE",
    path: "/posts/{postId}/reactions/{reactionId}",
    write: true,
    destructive: true,
    pathParams: { postId: id("post"), reactionId: id("reaction") },
  },
  {
    name: "beamer_list_unread_posts",
    title: "List unread posts for a user",
    description:
      "Get the posts a given user has not read yet (only feed-visible posts). WARNING: by default this marks them as read; pass markAsRead=false to only peek.",
    method: "GET",
    path: "/unread",
    write: false,
    query: {
      ...segmentation,
      dateFrom: isoDate("Only posts published after this"),
      language: lang.describe("Language" + plan("Starter")),
      category: z.string().describe("Category."),
      traceableLinks: z.boolean().describe("Convert links to traceable links."),
      ignoreRequestDetails: z.boolean().describe("Ignore IP/browser/geolocation of this request."),
      saveViews: z.boolean().describe("Register views in Analytics (default true)."),
      markAsRead: z.boolean().describe("Mark returned posts as read for this user (default true)."),
      ignoreFilters: z.boolean().describe("Ignore segmentation (needs permission)."),
      maxResults: max10,
      page,
      ...viewerIdentity,
    },
  },
  {
    name: "beamer_count_unread_posts",
    title: "Count unread posts for a user",
    description: "Count unread posts for a user. Also returns the feed and popup URLs for that user.",
    method: "GET",
    path: "/unread/count",
    write: false,
    query: {
      ...segmentation,
      dateFrom: isoDate("Only posts published after this"),
      language: lang,
      category: z.string().describe("Category."),
      theme: z.string().describe("CSS theme class" + plan("Pro")),
      ignoreFilters: z.boolean().describe("Ignore segmentation (needs permission)."),
      ...viewerIdentity,
    },
  },

  /* ---------- Feature requests (beta) ---------- */
  {
    name: "beamer_list_feature_requests",
    title: "List feature requests",
    description: "List feature requests (ideas / roadmap items). Filter by status, category, visibility or text. Max 10 per page.",
    method: "GET",
    path: "/requests",
    write: false,
    query: {
      filters: z.string().describe("Segmentation filter" + plan("Pro")),
      dateFrom: isoDate("Only requests created after this"),
      dateTo: isoDate("Only requests created before this (default: now)."),
      language: lang,
      category: z.string().describe("Category."),
      status: z.string().describe("Status."),
      visible: z.boolean().describe("true = only visible, false = only hidden; omit for both."),
      search: z.string().describe("Text contained in the title or content."),
      maxResults: max10,
      page,
    },
  },
  {
    name: "beamer_count_feature_requests",
    title: "Count feature requests",
    description: "Count feature requests matching the same filters as beamer_list_feature_requests.",
    method: "GET",
    path: "/requests/count",
    write: false,
    query: {
      filters: z.string().describe("Segmentation filter" + plan("Pro")),
      dateFrom: isoDate("Only requests created after this"),
      dateTo: isoDate("Only requests created before this (default: now)."),
      language: lang,
      category: z.string().describe("Category."),
      status: z.string().describe("Status."),
      visible: z.boolean().describe("Visibility filter."),
      search: z.string().describe("Text contained in the title or content."),
    },
  },
  {
    name: "beamer_get_feature_request",
    title: "Get feature request",
    description: "Get one feature request by ID (translations, status, vote and comment counts).",
    method: "GET",
    path: "/requests/{featureRequestId}",
    write: false,
    pathParams: { featureRequestId: id("feature request") },
  },
  {
    name: "beamer_create_feature_request",
    title: "Create feature request",
    description:
      "Create a feature request. Give either internalUserEmail (a team member) or an end user (userId / userEmail / userFirstname / userLastname).",
    method: "POST",
    path: "/requests",
    write: true,
    body: featureRequestBody,
  },
  {
    name: "beamer_update_feature_request",
    title: "Update feature request",
    description: "Update a feature request (e.g. change its status, visibility or category).",
    method: "PUT",
    path: "/requests/{featureRequestId}",
    write: true,
    idempotent: true,
    pathParams: { featureRequestId: id("feature request") },
    body: featureRequestBody,
  },
  {
    name: "beamer_delete_feature_request",
    title: "Delete feature request",
    description: "Permanently delete a feature request.",
    method: "DELETE",
    path: "/requests/{featureRequestId}",
    write: true,
    destructive: true,
    pathParams: { featureRequestId: id("feature request") },
  },
  {
    name: "beamer_list_feature_request_comments",
    title: "List feature request comments",
    description: "List comments on a feature request. Max 10 per page.",
    method: "GET",
    path: "/requests/{featureRequestId}/comments",
    write: false,
    pathParams: { featureRequestId: id("feature request") },
    query: {
      dateFrom: isoDate("Only comments after this"),
      dateTo: isoDate("Only comments before this (default: now)."),
      visible: z.boolean().describe("Visibility filter."),
      language: lang,
      search: z.string().describe("Text contained in the comment."),
      maxResults: max10,
      page,
    },
  },
  {
    name: "beamer_count_feature_request_comments",
    title: "Count feature request comments",
    description: "Count comments on a feature request.",
    method: "GET",
    path: "/requests/{featureRequestId}/comments/count",
    write: false,
    pathParams: { featureRequestId: id("feature request") },
    query: {
      dateFrom: isoDate("Only comments after this"),
      dateTo: isoDate("Only comments before this (default: now)."),
      visible: z.boolean().describe("Visibility filter."),
      language: lang,
      search: z.string().describe("Text contained in the comment."),
    },
  },
  {
    name: "beamer_get_feature_request_comment",
    title: "Get feature request comment",
    description: "Get one comment on a feature request.",
    method: "GET",
    path: "/requests/{featureRequestId}/comments/{commentId}",
    write: false,
    pathParams: { featureRequestId: id("feature request"), commentId: id("comment") },
  },
  {
    name: "beamer_create_feature_request_comment",
    title: "Create feature request comment",
    description: "Add a comment to a feature request on behalf of an end user.",
    method: "POST",
    path: "/requests/{featureRequestId}/comments",
    write: true,
    pathParams: { featureRequestId: id("feature request") },
    body: {
      text: z.string().describe("Comment text."),
      visible: z.boolean().describe("Whether the comment is publicly visible."),
      ...endUserAuthor,
    },
  },
  {
    name: "beamer_delete_feature_request_comment",
    title: "Delete feature request comment",
    description: "Permanently delete a comment on a feature request.",
    method: "DELETE",
    path: "/requests/{featureRequestId}/comments/{commentId}",
    write: true,
    destructive: true,
    pathParams: { featureRequestId: id("feature request"), commentId: id("comment") },
  },
  {
    name: "beamer_list_feature_request_votes",
    title: "List feature request votes",
    description: "List the votes on a feature request (who voted and when). Max 10 per page.",
    method: "GET",
    path: "/requests/{featureRequestId}/votes",
    write: false,
    pathParams: { featureRequestId: id("feature request") },
    query: {
      dateFrom: isoDate("Only votes after this"),
      dateTo: isoDate("Only votes before this (default: now)."),
      maxResults: max10,
      page,
    },
  },
  {
    name: "beamer_count_feature_request_votes",
    title: "Count feature request votes",
    description: "Count the votes on a feature request.",
    method: "GET",
    path: "/requests/{featureRequestId}/votes/count",
    write: false,
    pathParams: { featureRequestId: id("feature request") },
  },
  {
    name: "beamer_get_feature_request_vote",
    title: "Get feature request vote",
    description: "Get one vote on a feature request.",
    method: "GET",
    path: "/requests/{featureRequestId}/votes/{voteId}",
    write: false,
    pathParams: { featureRequestId: id("feature request"), voteId: id("vote") },
  },
  {
    name: "beamer_create_feature_request_vote",
    title: "Vote for a feature request",
    description: "Register a vote on a feature request on behalf of an end user.",
    method: "POST",
    path: "/requests/{featureRequestId}/votes",
    write: true,
    pathParams: { featureRequestId: id("feature request") },
    body: { ...endUserAuthor },
  },
  {
    name: "beamer_delete_feature_request_vote",
    title: "Delete feature request vote",
    description: "Permanently delete a vote on a feature request.",
    method: "DELETE",
    path: "/requests/{featureRequestId}/votes/{voteId}",
    write: true,
    destructive: true,
    pathParams: { featureRequestId: id("feature request"), voteId: id("vote") },
  },

  /* ---------- Users (Scale plan) ---------- */
  {
    name: "beamer_list_users",
    title: "List users",
    description:
      "Query users tracked by Beamer Analytics (Beamer Scale plan only). Sort by any attribute (prefix '-' for descending). Max 100 per page.",
    method: "GET",
    path: "/users",
    write: false,
    query: {
      userId: z.string().describe("Your user ID (the `user_id` passed to the Beamer script)."),
      beamerId: z.string().describe("Beamer-generated user ID."),
      userEmail: z.string().describe("Email."),
      sort: z.string().describe("Attribute to sort by, e.g. 'lastSeen' or '-lastSeen'. Default: firstSeen ascending."),
      maxResults: max100,
      page,
    },
  },
  {
    name: "beamer_create_user",
    title: "Create user",
    description: "Create a user in Beamer" + plan("Scale"),
    method: "POST",
    path: "/users",
    write: true,
    body: userBody,
  },
  {
    name: "beamer_update_users",
    title: "Update users",
    description:
      "Update the users matching matchUserId / matchBeamerId / matchUserEmail with the given fields" + plan("Scale"),
    method: "PUT",
    path: "/users",
    write: true,
    idempotent: true,
    query: {
      matchUserId: z.string().describe("Update users with this userId."),
      matchBeamerId: z.string().describe("Update users with this beamerId."),
      matchUserEmail: z.string().describe("Update users with this email."),
    },
    body: userBody,
  },
  {
    name: "beamer_delete_users",
    title: "Delete users",
    description:
      "Permanently delete users from Beamer" + plan("Scale") + ". Give at least one of userId, beamerId, userEmail (several values separated by ';').",
    method: "DELETE",
    path: "/users",
    write: true,
    destructive: true,
    query: {
      userId: z.string().describe("User ID(s), separated by ';'."),
      beamerId: z.string().describe("Beamer ID(s), separated by ';'."),
      userEmail: z.string().describe("Email(s), separated by ';'."),
    },
  },

  /* ---------- NPS ---------- */
  {
    name: "beamer_list_nps_responses",
    title: "List NPS responses",
    description: "List NPS survey responses (score and feedback). Filter by date, score range or text. Max 100 per page.",
    method: "GET",
    path: "/nps",
    write: false,
    query: {
      dateFrom: isoDate("Only responses after this"),
      dateTo: isoDate("Only responses before this (default: now)."),
      scoreFrom: z.number().int().min(0).max(10).describe("Minimum score (0-10)."),
      scoreTo: z.number().int().min(0).max(10).describe("Maximum score (0-10)."),
      search: z.string().describe("Text in the feedback or the user's name."),
      maxResults: max100,
      page,
    },
  },
  {
    name: "beamer_count_nps_responses",
    title: "Count NPS responses",
    description:
      "Count NPS responses. Tip: count scoreFrom=9 (promoters) and scoreTo=6 (detractors) against the total to compute the NPS.",
    method: "GET",
    path: "/nps/count",
    write: false,
    query: {
      dateFrom: isoDate("Only responses after this"),
      dateTo: isoDate("Only responses before this (default: now)."),
      scoreFrom: z.number().int().min(0).max(10).describe("Minimum score (0-10)."),
      scoreTo: z.number().int().min(0).max(10).describe("Maximum score (0-10)."),
      search: z.string().describe("Text in the feedback or the user's name."),
    },
  },
  {
    name: "beamer_check_nps",
    title: "Check NPS eligibility",
    description: "Check whether the NPS survey should be shown to a given user right now.",
    method: "GET",
    path: "/nps/check",
    write: false,
    query: {
      userId: z.string().describe("User ID."),
      beamerId: z.string().describe("Beamer ID."),
      userEmail: z.string().describe("Email."),
      userFirstName: z.string().describe("First name."),
      userLastName: z.string().describe("Last name."),
      filter: z.string().describe("Segmentation filters applied to the user."),
      url: z.string().describe("URL the user is currently on."),
      createdAt: isoDate("User sign-up"),
      language: lang,
      mobile: z.boolean().describe("Whether the user is on mobile (default false)."),
      multi: z.boolean().describe("Treat different userIds on the same device as different users (default false)."),
    },
  },
  {
    name: "beamer_send_nps_email",
    title: "Send NPS email survey",
    description: "Email the NPS survey to a user. Returns 204 if it had already been sent.",
    method: "POST",
    path: "/nps/email",
    write: true,
    body: { userEmail: z.string().describe("Email of the user to survey.") },
  },
  {
    name: "beamer_get_nps_link",
    title: "Get NPS survey link",
    description: "Generate a single-use NPS survey link for a user.",
    method: "GET",
    path: "/nps/link",
    write: false,
    query: {
      userId: z.string().describe("User ID."),
      userEmail: z.string().describe("Email."),
      userFirstName: z.string().describe("First name."),
      userLastName: z.string().describe("Last name."),
    },
  },

  /* ---------- Team (beta) ---------- */
  {
    name: "beamer_invite_team_member",
    title: "Invite team member",
    description: "Invite someone to the Beamer account with a role.",
    method: "POST",
    path: "/team",
    write: true,
    body: { email: z.string().describe("Email to invite."), role: roleEnum.describe("Role.") },
  },
  {
    name: "beamer_update_team_member",
    title: "Change team member role",
    description: "Change the role of a Beamer team member.",
    method: "PUT",
    path: "/team",
    write: true,
    idempotent: true,
    body: { email: z.string().describe("Team member email."), role: roleEnum.describe("New role.") },
  },
  {
    name: "beamer_remove_team_member",
    title: "Remove team member",
    description: "Remove a member from the Beamer account.",
    method: "DELETE",
    path: "/team",
    write: true,
    destructive: true,
    body: { email: z.string().describe("Team member email.") },
  },

  /* ---------- Privacy ---------- */
  {
    name: "beamer_delete_user_data",
    title: "Delete all data of a user (GDPR)",
    description:
      "Permanently delete ALL data of a user: feedback (comments, reactions, NPS) and analytics (views, clicks). Give at least one of userId, beamerId, userEmail. Irreversible.",
    method: "DELETE",
    path: "/privacy",
    write: true,
    destructive: true,
    query: {
      userId: z.string().describe("User ID."),
      beamerId: z.string().describe("Beamer ID(s), separated by ';'."),
      userEmail: z.string().describe("Email(s), separated by ';'."),
    },
  },
];

/** Query args of beamer_update_users are renamed to avoid clashing with body fields. */
export const QUERY_RENAMES: Record<string, Record<string, string>> = {
  beamer_update_users: { matchUserId: "userId", matchBeamerId: "beamerId", matchUserEmail: "userEmail" },
};

/** Tools that require at least one of these args. */
export const AT_LEAST_ONE: Record<string, string[]> = {
  beamer_delete_users: ["userId", "beamerId", "userEmail"],
  beamer_delete_user_data: ["userId", "beamerId", "userEmail"],
  beamer_update_users: ["matchUserId", "matchBeamerId", "matchUserEmail"],
};
