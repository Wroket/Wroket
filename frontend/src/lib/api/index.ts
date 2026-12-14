export type {
  WorkingHours,
  ScheduledSlot,
  SuggestedSlot,
  SlotProposal,
  SlotReasonCode,
  GoogleCalendarEntry,
  BookableCalendarOption,
  PreferredBookingTarget,
  GoogleAccountPublic,
  MicrosoftAccountPublic,
  AuthMeResponse,
  FreeQuotaSnapshot,
  BillingPlan,
  Entitlements,
  ActivityLogEntry,
  NotificationDeliveryMode,
  NotificationOutboundFrequency,
} from "./core";

export type { TodayAvailability } from "./calendar";

export {
  login,
  fetchPendingTwoFactorMeta,
  sendEmailOtpForPendingLogin,
  verifyTwoFactor,
  totpSetup,
  totpEnable,
  totpDisable,
  totpCancelSetup,
  requestEmail2faEnrollment,
  confirmEmail2faEnrollment,
  putTotpEmailFallback,
  requestEmail2faDisableOtp,
  disableEmailOtp2fa,
  register,
  verifyEmailApi,
  resendVerificationApi,
  forgotPasswordApi,
  resetPasswordApi,
  getGoogleSsoUrl,
  getMicrosoftSsoUrl,
  shareInviteApi,
  getMe,
  createBillingPortalSession,
  updateProfile,
  logout,
  changePassword,
  getMySessions,
  revokeMySession,
  revokeOtherSessions,
  getMyExport,
  deleteMyAccount,
  getMyActivity,
  globalSearch,
  lookupUser,
  lookupUserByUid,
} from "./auth";
export type { SearchResult, LoginOutcome, TwoFactorMethod, UserSessionInfo } from "./auth";

export {
  getTodos,
  getTodoById,
  getAssignedTodos,
  getArchivedTodos,
  createTodo,
  updateTodo,
  deleteTodo,
  deleteArchivedTodoPermanently,
  purgeAllArchivedTodos,
  reorderTodos,
  moveTodoApi,
  exportTasksCsv,
  exportTasks,
  importTasks,
  previewTaskImport,
  confirmTaskImport,
  getTaskActivity,
  getComments,
  getCommentCounts,
  getAttachmentCounts,
  postCommentApi,
  editCommentApi,
  deleteCommentApi,
  toggleReactionApi,
  uploadAttachment,
  getAttachments,
  downloadAttachment,
  deleteAttachmentApi,
} from "./todos";
export type {
  Priority,
  Effort,
  TodoStatus,
  AssignmentStatus,
  RecurrenceFrequency,
  Recurrence,
  Todo,
  CreateTodoPayload,
  UpdateTodoPayload,
  MoveTodoPayload,
  MoveTodoStrategy,
  MoveTodoApiResult,
  Comment,
  CommentPostResult,
  Attachment,
  TaskImportPreviewResult,
} from "./todos";

export {
  getCollaborators,
  getEmailSuggestions,
  getReceivedInvitations,
  inviteCollaborator,
  resendCollaboratorInvite,
  removeCollaborator,
  acceptCollaboration,
  declineCollaboration,
  getTeams,
  createTeam,
  addTeamMember,
  removeTeamMemberApi,
  updateMemberRoleApi,
  getTeamDashboard,
  getTeamPortfolio,
  getPersonalPortfolio,
  getTeamReporting,
  deleteTeamApi,
  getOwnedTeams,
  transferTeamOwnership,
  getTeamCollaborators,
  addTeamCollaboratorApi,
  removeTeamCollaboratorApi,
  getWorkspaceAdmins,
  addWorkspaceAdminApi,
  removeWorkspaceAdminApi,
  getTeamFeatures,
  patchTeamFeaturesApi,
  createTeamBillingPortalSession,
  getNotifications,
  getUnreadCount,
  markNotificationRead,
  markAllNotificationsRead,
  dismissNotification,
} from "./teams";
export type {
  Collaborator,
  TeamCollaborator,
  TeamMemberRole,
  TeamMember,
  Team,
  WorkspaceAdmin,
  TeamFeatureFlags,
  ReceivedInvitation,
  TeamDashboardData,
  TeamPortfolioSnapshot,
  TeamPortfolioProjectRow,
  TeamReportingPeriodDays,
  TeamReportingMemberRow,
  TeamReportingProjectRow,
  TeamReportingVelocityWeek,
  TeamReportingSnapshot,
  TeamReportingResponse,
  NotificationType,
  AppNotification,
} from "./teams";

export {
  getProjects,
  getProject,
  getProjectAccess,
  putProjectAccess,
  createProject,
  updateProject,
  deleteProjectApi,
  reorderProjects,
  getProjectTodos,
  getAllProjectTodos,
  createPhase,
  updatePhaseApi,
  deletePhaseApi,
  convertPhaseToSubproject,
  convertSubprojectToPhase,
  uploadCsvPreview,
  confirmCsvImport,
  exportProjectData,
  importProjectTasksFile,
  getProjectMilestones,
  createProjectMilestone,
  updateProjectMilestone,
  deleteProjectMilestone,
  getProjectCustomFieldDefs,
  createProjectCustomFieldDef,
  deleteProjectCustomFieldDef,
  getProjectNotesApi,
  seedProjectTemplate,
} from "./projects";
export type {
  ProjectStatus,
  ProjectPhase,
  ProjectMilestone,
  ProjectCustomFieldDef,
  CustomFieldType,
  Project,
  ProjectAccessRole,
  ProjectAccessEntry,
  ProjectAccessInfo,
  CreateProjectPayload,
  UpdateProjectPayload,
  CreatePhasePayload,
  UpdatePhasePayload,
  ConvertPhaseToSubprojectPayload,
  ImportParsedTask,
  ImportError,
  ImportPreview,
  SeedTemplatePayload,
  SeedTemplateResult,
} from "./projects";

export type { SlotConflict, BookSlotResult } from "./calendar";
export {
  getTaskSlots,
  bookTaskSlot,
  clearTaskSlot,
  getCalendarEvents,
  getGoogleAuthUrl,
  disconnectGoogleCalendar,
  getAccountCalendars,
  saveAccountCalendars,
  setPriorityCalendarAccount,
  disconnectGoogleAccount,
  getMicrosoftAuthUrl,
  disconnectMicrosoftCalendar,
  getMicrosoftAccountCalendars,
  saveMicrosoftAccountCalendars,
  disconnectMicrosoftAccount,
  getInAppScheduledSlotsPendingCount,
  syncInAppScheduledSlotsToCalendar,
  syncOneScheduledSlotToCalendar,
} from "./calendar";
export type {
  CalendarEvent,
  CalendarEventsResponse,
  InAppSlotsPendingCountResponse,
  SyncInAppScheduledSlotsResponse,
  SyncOneInAppScheduledSlotResponse,
} from "./calendar";

export {
  getNotes,
  getSharedNotes,
  getNotesByTodo,
  getNoteApi,
  getTodoNoteMap,
  createNoteApi,
  updateNoteApi,
  deleteNoteApi,
  getArchivedNotes,
  restoreArchivedNoteApi,
  purgeArchivedNoteApi,
  syncNotesApi,
  exportNotesMarkdown,
  exportNotes,
  importNotesFile,
  getNoteFolders,
  createNoteFolderApi,
  deleteNoteFolderApi,
} from "./notes";
export type { Note, NoteFolderSummary } from "./notes";

export {
  getWebhooks,
  saveWebhook,
  deleteWebhookApi,
  testWebhookApi,
} from "./webhooks";
export type {
  WebhookEvent,
  WebhookPlatform,
  WebhookConfig,
} from "./webhooks";

export {
  listApiKeys,
  createApiKey,
  revokeApiKey,
  mcpEndpointUrl,
} from "./apiKeys";
export type { ApiKeyPublic, CreateApiKeyResponse } from "./apiKeys";

export {
  authorizeExtension,
  listExtensionBrowsers,
  revokeExtensionBrowser,
  isAllowedExtensionRedirectUri,
} from "./extension";
export type { ExtensionAuthorizeResponse } from "./extension";
export type { ClipSource } from "./clipSource";

export {
  getAdminStats,
  getAdminUsers,
  getAdminInvites,
  getAdminActivity,
  getAdminSessions,
  getAdminIntegrations,
  getAdminUserExport,
  deleteAdminUser,
  getAdminCompletionRates,
  postAdminUserBillingPortalSession,
  patchAdminUserBillingPlan,
  patchAdminUserEarlyBird,
  postAdminInviteRemind,
  deleteAdminInvite,
  getAdminEngagement,
  getAdminOps,
  getAdminLeads,
} from "./admin";
export type {
  AdminStats,
  AdminUser,
  AdminInviteLogEntry,
  InviteConversionStatus,
  InviteLogEntry,
  SessionInfo,
  IntegrationOverview,
  CompletionRate,
  AdminEngagementPeriodDays,
  AdminEngagementSnapshot,
  AdminOpsSnapshot,
  AdminPricingLead,
  AdminPricingLeadsSnapshot,
} from "./admin";

export { postPricingContact } from "./marketing";
export type { PostPricingContactBody, PostPricingContactResult } from "./marketing";
export { postFeedback } from "./feedback";
export type { PostFeedbackBody, PostFeedbackResult } from "./feedback";
export { postEarlyBirdEnroll } from "./earlyBird";
export type { PostEarlyBirdEnrollBody, PostEarlyBirdEnrollResult } from "./earlyBird";

export { previewNotionImport, confirmNotionImport } from "./notionImport";
export type {
  NotionImportPreview,
  NotionImportConfirmResult,
  NotionDatabasePreview,
  NotionImportCapacity,
} from "./notionImport";

export {
  getSharedProjectView,
  listProjectShareLinks,
  createProjectShareLink,
  revokeProjectShareLink,
  buildShareProjectUrl,
} from "./projectShare";
export type { ProjectShareLink, SharedProjectView, ShareLinkExpiryDays, ShareLinkTab } from "./projectShare";

export {
  getTodoTimeSessions,
  getActiveTimer,
  stopActiveTimer,
  startTodoTimer,
  stopTodoTimer,
  addManualTodoTimeSession,
} from "./timeSessions";
export type { TimeSession, TimeSessionsResponse } from "./timeSessions";

export {
  previewAssistCommittee,
  applyAssistCommitteeShare,
  previewAssistPlanWeek,
  applyAssistPlanWeekBooks,
  previewAssistRisks,
} from "./assist";
export type {
  AssistCommitteePreview,
  AssistPlanWeekPreview,
  AssistRisksPreview,
  AssistPlanWeekApplyResult,
  AssistDigestTodo,
  AssistPlanWeekSuggestion,
} from "./assist";

export {
  getContacts,
  getContact,
  createContact,
  updateContact,
  deleteContact,
} from "./contacts";
export type { Contact, CreateContactPayload, UpdateContactPayload } from "./contacts";
