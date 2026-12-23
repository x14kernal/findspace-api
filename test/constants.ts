export const PATHS = {
  signup: '/api/auth/signup',
  login: '/api/auth/login',
  refresh: '/api/auth/refresh',
  logout: '/api/auth/logout',
  google: '/api/auth/google',

  me: '/api/me',
  avatar: '/api/me/avatar',
  profile: '/api/me/profile',

  countries: '/api/countries',
  features: '/api/features',

  workspace: '/api/owner/workspace',
  workspaceAvailability: '/api/owner/workspace/availability',
  workspaceImages: '/api/owner/workspace/images',
  workspaceImage: (id: string) => `/api/owner/workspace/images/${id}`,
  workspaceImagePrimary: (id: string) => `/api/owner/workspace/images/${id}/primary`,

  rooms: '/api/owner/rooms',
  publicRooms: '/api/rooms',
  room: (id: string) => `/api/owner/rooms/${id}`,
  roomAvailability: (id: string) => `/api/owner/rooms/${id}/availability`,
  roomFeatures: (id: string) => `/api/owner/rooms/${id}/features`,
  roomUnavailability: (roomId: string) => `/api/owner/rooms/${roomId}/unavailability`,
  publicRoom: (id: string) => `/api/rooms/${id}`,
  roomUnavailabilityItem: (roomId: string, id: string) =>
    `/api/owner/rooms/${roomId}/unavailability/${id}`,

  bookings: '/api/me/bookings',
  myBookings: '/api/me/bookings',
  booking: (id: string) => `/api/me/bookings/${id}`,
  cancelBooking: (id: string) => `/api/me/bookings/${id}/cancel`,
  ownerBookings: '/api/owner/bookings',
  ownerBooking: (id: string) => `/api/owner/bookings/${id}`,
  confirmOwnerBooking: (id: string) => `/api/owner/bookings/${id}/confirm`,
  cancelOwnerBooking: (id: string) => `/api/owner/bookings/${id}/cancel`,

  adminBookings: '/api/admin/bookings',
  adminBooking: (id: string) => `/api/admin/bookings/${id}`,
  adminRooms: '/api/admin/rooms',
  adminRoom: (id: string) => `/api/admin/rooms/${id}`,
  adminWorkspaces: '/api/admin/workspaces',
  adminWorkspace: (id: string) => `/api/admin/workspaces/${id}`,
  adminUsers: '/api/admin/users',
  adminUser: (id: string) => `/api/admin/users/${id}`,

  notifications: '/api/me/notifications',
  readNotification: (id: string) => `/api/me/notifications/${id}/read`,
};
