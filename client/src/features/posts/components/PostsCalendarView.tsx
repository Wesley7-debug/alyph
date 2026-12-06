import type { CalendarPost } from "@alyph/shared";
import { PostCalendar } from "./PostCalendar";
import { shiftMonth, todayPartsInTimeZone } from "../timezone";

interface CalendarMonth {
  year: number;
  monthIndex: number;
}

interface PostsCalendarViewProps {
  calendar: CalendarMonth;
  weekStartsOn: number;
  timezone: string;
  posts: CalendarPost[];
  loading: boolean;
  error: string | null;
  onCalendarChange: (calendar: CalendarMonth) => void;
  onRetry: () => void;
  onOpenPost: (postId: string) => void;
  onCreateOnDay: (dayKey: string) => void;
}

export function PostsCalendarView({
  calendar,
  weekStartsOn,
  timezone,
  posts,
  loading,
  error,
  onCalendarChange,
  onRetry,
  onOpenPost,
  onCreateOnDay,
}: PostsCalendarViewProps) {
  return (
    <PostCalendar
      year={calendar.year}
      monthIndex={calendar.monthIndex}
      weekStartsOn={weekStartsOn}
      timezone={timezone}
      posts={posts}
      loading={loading}
      error={error}
      onRetry={onRetry}
      onPrev={() =>
        onCalendarChange(
          shiftMonth(calendar.year, calendar.monthIndex, -1),
        )
      }
      onNext={() =>
        onCalendarChange(shiftMonth(calendar.year, calendar.monthIndex, 1))
      }
      onToday={() => {
        const today = todayPartsInTimeZone(timezone);
        onCalendarChange({
          year: today.year,
          monthIndex: today.monthIndex,
        });
      }}
      onOpenPost={onOpenPost}
      onCreateOnDay={onCreateOnDay}
    />
  );
}
