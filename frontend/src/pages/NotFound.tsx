import { Link } from 'react-router-dom';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';

export const NotFound = () => (
  <div className="max-w-xl mx-auto py-10">
    <Card className="text-center">
      <p className="text-sm font-medium text-accent-hover mb-2">404</p>
      <h1 className="mtg-page-title">Page not found</h1>
      <p className="text-sm text-muted mt-2 mb-6">
        The page you were looking for doesn&apos;t exist or may have moved.
      </p>
      <Button asChild variant="primary">
        <Link to="/">Go back home</Link>
      </Button>
    </Card>
  </div>
);
