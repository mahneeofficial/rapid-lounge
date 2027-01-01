import React, { useEffect, useState } from 'react';
import {
  StkWaitingStage,
  type StkStageStatus,
} from '../payments/StkWaitingStage';
import { resolveTillForZone } from '../../utils/tillConfig';

interface MpesaWaitingAnimationProps {
  amount?: number;
  tillNumber?: string;
  statusText?: string;
  compact?: boolean;
  timeoutSeconds?: number;
  status?: StkStageStatus;
  resultDesc?: string;
  onResendStk?: () => void;
  onSwitchToManualTill?: () => void;
  onTryAgain?: () => void;
}

export const MpesaWaitingAnimation: React.FC<MpesaWaitingAnimationProps> = ({
  amount = 0,
  tillNumber,
  statusText,
  timeoutSeconds = 60,
  status = 'waiting',
  resultDesc,
  onResendStk,
  onSwitchToManualTill,
  onTryAgain,
}) => {
  const [elapsed, setElapsed] = useState(0);
  const activeTill = tillNumber || resolveTillForZone().tillNumber;

  useEffect(() => {
    if (status !== 'waiting') return;
    setElapsed(0);
    const secTimer = window.setInterval(() => {
      setElapsed((prev) => (prev < timeoutSeconds ? prev + 1 : timeoutSeconds));
    }, 1000);
    return () => window.clearInterval(secTimer);
  }, [timeoutSeconds, status]);

  const secondsLeft = Math.max(0, timeoutSeconds - elapsed);

  return (
    <StkWaitingStage
      amount={amount}
      tillNumber={activeTill}
      secondsLeft={secondsLeft}
      totalSeconds={timeoutSeconds}
      elapsedSeconds={elapsed}
      status={status}
      resultDesc={resultDesc || (status === 'failed' ? statusText : undefined)}
      onResendStk={onResendStk}
      onSwitchToManualTill={onSwitchToManualTill}
      onTryAgain={onTryAgain}
    />
  );
};