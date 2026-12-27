import { useEffect, useMemo, useState } from 'react';
import { getPublicReadingList } from '../../api/siteData';
import { normalizeReadingList } from './readingList';

export function usePublicReadingList() {
  const [rawBooks, setRawBooks] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let isActive = true;

    setIsLoading(true);
    setError('');

    getPublicReadingList()
      .then((nextBooks) => {
        if (isActive) {
          setRawBooks(nextBooks);
        }
      })
      .catch((requestError) => {
        if (isActive) {
          setError(requestError.message || 'Failed to load reading list.');
        }
      })
      .finally(() => {
        if (isActive) {
          setIsLoading(false);
        }
      });

    return () => {
      isActive = false;
    };
  }, []);

  const books = useMemo(() => normalizeReadingList(rawBooks), [rawBooks]);

  return { books, isLoading, error };
}
