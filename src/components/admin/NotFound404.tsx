import React from 'react';
import { ErrorPage } from '../ui/ErrorPage';

interface NotFound404Props {
  onBackHome: () => void;
}

export const NotFound404: React.FC<NotFound404Props> = ({ onBackHome }) => {
  return <ErrorPage code="404" onPrimary={onBackHome} />;
};