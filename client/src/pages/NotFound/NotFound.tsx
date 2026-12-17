import { Link } from 'react-router-dom';

const NotFound = () => (
  <div className="flex min-h-[70vh] flex-col items-center justify-center gap-3 p-6 text-center">
    <p className="font-display text-5xl font-semibold text-primary">404</p>
    <p className="text-sm text-muted-foreground">页面不存在或已被移动</p>
    <Link
      to="/"
      className="text-sm text-primary underline-offset-4 hover:underline"
    >
      返回工作台
    </Link>
  </div>
);

export default NotFound;
