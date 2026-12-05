import type { Server as HttpServer } from 'http';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import { config } from './config';
import {
  ADMIN_COOKIE_NAME,
  STUDENT_COOKIE_NAME,
  verifyAdminTokenString,
  verifyStudentTokenString,
} from './middleware/auth';
import type { AdminRecord, BilingualText } from './db/store';

export interface OnlineAdminInfo {
  id: string;
  displayName: BilingualText;
  role: 'owner' | 'admin';
  canReviewComments: boolean;
  connectedAt: string;
}

let ioInstance: SocketIOServer | null = null;
// Map socketId -> OnlineAdminInfo
const onlineAdminSockets = new Map<string, OnlineAdminInfo>();

function parseCookieHeader(raw: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw) return out;
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    out[key] = val;
  }
  return out;
}

export function getOnlineAdmins(): OnlineAdminInfo[] {
  // Deduplicate by admin ID (an admin may have 2 tabs open)
  const byId = new Map<string, OnlineAdminInfo>();
  for (const info of onlineAdminSockets.values()) {
    if (!byId.has(info.id)) byId.set(info.id, info);
  }
  return [...byId.values()];
}

function broadcastOnlineAdmins() {
  ioInstance?.to('admins').emit('admins:online', getOnlineAdmins());
}

async function authenticateSocketTokens(socket: Socket) {
  const cookies = parseCookieHeader(socket.handshake.headers.cookie);
  const authObj = (socket.handshake.auth || {}) as {
    studentToken?: string;
    adminToken?: string;
    token?: string;
  };

  const studentToken = authObj.studentToken || authObj.token || cookies[STUDENT_COOKIE_NAME];
  const adminToken = authObj.adminToken || authObj.token || cookies[ADMIN_COOKIE_NAME];

  if (studentToken) {
    const verifiedStudent = await verifyStudentTokenString(studentToken);
    if (verifiedStudent) {
      socket.data.studentId = verifiedStudent.student.id;
      socket.data.studentSection = verifiedStudent.student.section;
      socket.join(`user:${verifiedStudent.student.id}`);
      socket.join(`section:${verifiedStudent.student.section}`);
    }
  }

  if (adminToken) {
    const verifiedAdmin = await verifyAdminTokenString(adminToken);
    if (verifiedAdmin) {
      attachAdminToSocket(socket, verifiedAdmin.admin);
    }
  }
}

function attachAdminToSocket(socket: Socket, admin: AdminRecord) {
  const canReviewComments = admin.role === 'owner' || Boolean(admin.permissions.comments);
  socket.data.adminId = admin.id;
  socket.data.canReviewComments = canReviewComments;
  socket.join('admins');
  if (canReviewComments) {
    socket.join('admins:comments');
  }
  onlineAdminSockets.set(socket.id, {
    id: admin.id,
    displayName: admin.displayName,
    role: admin.role,
    canReviewComments,
    connectedAt: new Date().toISOString(),
  });
  broadcastOnlineAdmins();
}

export function initSocket(httpServer: HttpServer): SocketIOServer {
  ioInstance = new SocketIOServer(httpServer, {
    destroyUpgrade: false,
    cors: {
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        const allowed = [config.clientUrl, `http://localhost:${config.port}`, 'http://localhost:5173'];
        if (allowed.includes(origin) || origin.endsWith('.run.app')) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
    },
  });

  ioInstance.on('connection', async (socket) => {
    socket.join('everyone');
    await authenticateSocketTokens(socket);

    // Public section subscription (sections are public data: assignments/news/exams)
    socket.on('join:section', (section: string) => {
      if (['A', 'B', 'C'].includes(section)) {
        socket.leave('section:A');
        socket.leave('section:B');
        socket.leave('section:C');
        socket.join(`section:${section}`);
      }
    });

    // Strictly authenticated student room join (never allow joining another student's room)
    socket.on('join:user', async (payload?: string | { token?: string }) => {
      const cookies = parseCookieHeader(socket.handshake.headers.cookie);
      const token =
        (typeof payload === 'object' && payload?.token) || cookies[STUDENT_COOKIE_NAME];
      if (!token) return;
      const verified = await verifyStudentTokenString(token);
      if (verified) {
        socket.data.studentId = verified.student.id;
        socket.join(`user:${verified.student.id}`);
      }
    });

    // Waiting-for-approval room (strictly scoped to requestId created by that client)
    socket.on('join:login-request', (requestId: string) => {
      if (typeof requestId === 'string' && /^[a-f0-9]{16,40}$/i.test(requestId)) {
        socket.join(`login-request:${requestId}`);
      }
    });

    // Strictly authenticated admin room & online presence tracking
    socket.on('join:admins', async (payload?: { token?: string }) => {
      const cookies = parseCookieHeader(socket.handshake.headers.cookie);
      const token = payload?.token || cookies[ADMIN_COOKIE_NAME];
      if (!token) return;
      const verified = await verifyAdminTokenString(token);
      if (verified) {
        attachAdminToSocket(socket, verified.admin);
      }
    });

    socket.on('leave:admins', () => {
      socket.leave('admins');
      socket.leave('admins:comments');
      if (onlineAdminSockets.delete(socket.id)) {
        broadcastOnlineAdmins();
      }
    });

    socket.on('disconnect', () => {
      if (onlineAdminSockets.delete(socket.id)) {
        broadcastOnlineAdmins();
      }
    });
  });

  return ioInstance;
}

export function getIO(): SocketIOServer | null {
  return ioInstance;
}
