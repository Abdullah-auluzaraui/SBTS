import React from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from './ui';

interface LogoutConfirmModalProps {
  onClose: () => void;
  onConfirm: () => void;
}

const LogoutConfirmModal: React.FC<LogoutConfirmModalProps> = ({ onClose, onConfirm }) => {
  const { t } = useTranslation();
  return (
    <ConfirmDialog
      danger
      title={t('logout.title')}
      message={t('logout.message')}
      confirmLabel={t('logout.confirm')}
      cancelLabel={t('logout.cancel')}
      onClose={onClose}
      onConfirm={onConfirm}
    />
  );
};

export default LogoutConfirmModal;
