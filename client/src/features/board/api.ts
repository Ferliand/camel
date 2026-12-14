// Transport entry (#317): the api hub imports this instead of the UI barrel.
// Re-export only pure leaves; scripts/feature-modules/transport-entry.mjs checks it.
export {
	type CardAttachmentUploadResponse,
	cardAttachmentDownloadUrl,
	cardAttachmentOriginalUrl,
	cardAttachmentThumbnailUrl,
	createBoardApi,
} from "./boardApi";
