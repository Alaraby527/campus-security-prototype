import { Link } from 'react-router-dom';

import { ROLE_HOME, ROLE_HOME_LABEL } from '@/lib/role-access';
import { useAppStore } from '@/store/app-store';

const NotFound = () => {
  const { currentUser } = useAppStore();
  const role = currentUser?.role;
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="font-display text-5xl font-semibold text-primary">404</p>
      <p className="text-sm text-muted-foreground">页面不存在或已被移动</p>
      <Link
        to={role ? ROLE_HOME[role] : '/login'}
        className="text-sm text-primary underline-offset-4 hover:underline"
      >
        {role ? `返回${ROLE_HOME_LABEL[role]}` : '返回登录'}
      </Link>
    </div>
  );
};

export default NotFound;
