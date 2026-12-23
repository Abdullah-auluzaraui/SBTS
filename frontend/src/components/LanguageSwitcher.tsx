import React from 'react';
import { useTranslation } from 'react-i18next';
import { buttonClass } from './ui';

/** One button that offers the other language, written in that language. */
const LanguageSwitcher: React.FC = () => {
  const { i18n } = useTranslation();
  const next = i18n.language?.startsWith('en') ? 'ar' : 'en';

  return (
    <button type="button" lang={next} onClick={() => i18n.changeLanguage(next)} className={buttonClass('ghost', 'px-3')}>
      {next === 'ar' ? 'عربي' : 'English'}
    </button>
  );
};

export default LanguageSwitcher;
