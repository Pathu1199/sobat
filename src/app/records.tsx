import React from 'react';
import { RecordCalendar } from '../components/RecordCalendar';
import { TrophyShelf } from '../components/TrophyShelf';
import { Screen } from '../ui/components';

/**
 * Calendar and medals, from Progress: the record as a month, a gold star on each perfect day, and the whole trophy shelf, every
 * medal earned and the next of each. Progress itself keeps the last seven days and three medals.
 */
export default function Records() {
  return (
    <Screen>
      <RecordCalendar />
      <TrophyShelf />
    </Screen>
  );
}
