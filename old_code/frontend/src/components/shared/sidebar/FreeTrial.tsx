{
  /* <div className="my-2">
  {user ? (
    <>
      {trialActive && trialDays !== null && !closed ? (
        <div className="px-4 py-2 flex items-center justify-between gap-2 bg-blue-50 rounded-lg mx-2 mb-2">
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 bg-blue-500 rounded-full animate-pulse" />
            <div className="flex items-center gap-1">
              <span className="text-xs font-medium text-blue-700 bg-blue-100 rounded-full px-2 py-0.5 whitespace-nowrap xl:flex hidden">
                {lastCouponCode === '#5D_FREE_TRIAL'
                  ? '5-Day Trial'
                  : lastCouponCode === '#7D_CC_TRIAL'
                  ? '7-Day Trial'
                  : '14-Day Trial'}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-blue-700 whitespace-nowrap">
              {trialDays < 1
                ? (() => {
                    // Convert to hours
                    const hours = Math.floor(trialDays * 24);
                    if (hours > 0) {
                      return `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
                    }
                    // Convert to minutes if less than 1 hour
                    const minutes = Math.floor(trialDays * 24 * 60);
                    return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
                  })()
                : `${Math.ceil(trialDays)} ${
                    Math.ceil(trialDays) === 1 ? 'day' : 'days'
                  }`}{' '}
              left
            </span>
          </div>
        </div>
      ) : !trialActive ? (
        !lastCouponCode &&
        !productsLoading &&
        creditsRemaining === 0 &&
        orgAgents.length === 0 &&
        savedSearches.length === 0 &&
        leadPermissions?.leadAccessTypes.length === 0 &&
        !closed && (
          <div
            className="border border-blue-300 px-3 py-2 flex items-center justify-between gap-2 bg-blue-50 rounded-lg mx-2 mb-2 cursor-pointer hover:bg-blue-100 transition-colors relative overflow-hidden"
            onClick={() =>
              router.replace(`${START_ONBOARDING_PATH}?onboarding=&step=8`)
            }
          >
            <div className="flex items-center gap-2">
              <div className="h-2 w-2 bg-blue-500 rounded-full animate-pulse" />
              <span className="text-sm font-medium text-blue-700">
                Start Free Trial
              </span>
            </div>
            <div className="flex items-center gap-1">
              <span className="text-sm font-medium text-blue-700">7 days</span>
            </div>
            <div className="absolute inset-0 -translate-x-full animate-[shimmer_2s_infinite] bg-gradient-to-r from-transparent via-white/20 to-transparent" />
          </div>
        )
      ) : (
        !trialActive &&
        lastCouponCode &&
        !productsLoading &&
        leadPermissions?.leadAccessTypes.length === 0 &&
        !closed && (
          <div
            className="border border-blue-300 px-3 py-2 flex items-center justify-between gap-2 bg-blue-50 rounded-lg mx-2 mb-2 cursor-pointer hover:bg-blue-100 transition-colors relative overflow-hidden"
            onClick={() =>
              router.replace(`${START_ONBOARDING_PATH}?onboarding=&step=8`)
            }
          >
            <div className="flex items-center gap-2">
              <div className="h-2 w-2 bg-blue-500 rounded-full animate-pulse" />
              <span className="text-sm font-medium text-blue-700">
                Free Trial <br /> Has Ended
              </span>
            </div>
            <button
              onClick={() => router.push('/marketplace')}
              className="px-2 py-1 text-sm font-medium text-blue-700 bg-blue-100 rounded hover:bg-blue-200 transition-colors"
            >
              Renew
            </button>
            <div className="absolute inset-0 -translate-x-full animate-[shimmer_2s_infinite] bg-gradient-to-r from-transparent via-white/20 to-transparent" />
          </div>
        )
      )}
      <Tooltip
        content={`${(creditsRemaining || 0).toLocaleString()} credits`}
        show={closed && hoveredTab === 'credits'}
        side="right"
      >
        <div className="px-0.5 w-full">
          <div
            ref={creditsRef}
            onMouseEnter={() => setHoveredTab('credits')}
            onMouseLeave={() => setHoveredTab(null)}
            className={`${
              closed ? 'py-2 px-3' : 'px-4 py-2'
            } flex items-center bg-gray-50 rounded-lg ${
              closed ? 'justify-center' : 'grid grid-cols-[auto_1fr_auto] gap-3'
            }`}
          >
            <FaCoins
              className={`h-5 w-5 flex-shrink-0 ${getCreditsColorClass(
                creditsRemaining
              )}`}
            />
            {!closed && (
              <>
                <div className="min-w-0">
                  <span className="text-sm font-medium text-gray-700 truncate block">
                    {`${(creditsRemaining || 0).toLocaleString()} credits`}
                  </span>
                </div>
                <div className="h-2 w-16 bg-gray-200 rounded-full overflow-hidden flex-shrink-0">
                  <div
                    className={`h-full rounded-full ${getProgressBarColorClass(
                      creditsRemaining
                    )}`}
                    style={{
                      width: `${Math.min(
                        ((creditsRemaining || 0) / 2500) * 100,
                        100
                      )}%`,
                    }}
                  />
                </div>
              </>
            )}
          </div>
        </div>
      </Tooltip>
    </>
  ) : (
    <>
      {!closed && (
        <div
          className="px-4 py-2 flex items-center justify-between gap-2 bg-blue-50 rounded-lg mx-2 mb-2 cursor-pointer hover:bg-blue-100 transition-colors"
          onClick={() =>
            user
              ? void 0
              : tabClickHandler({
                  id: 'login',
                  label: 'Login',
                  icon: null,
                  path: 'login',
                })
          }
        >
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 bg-blue-500 rounded-full animate-pulse" />
            <span className="text-sm font-medium text-blue-700">
              Start Free Trial
            </span>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-sm font-medium text-blue-700">7 days</span>
          </div>
        </div>
      )}
      <Tooltip
        content="0 credits"
        show={closed && hoveredTab === 'credits'}
        side="right"
      >
        <div className="px-0.5 w-full">
          <div
            onClick={() =>
              user
                ? void 0
                : tabClickHandler({
                    id: 'login',
                    label: 'Login',
                    icon: null,
                    path: 'login',
                  })
            }
            onMouseEnter={() => setHoveredTab('credits')}
            onMouseLeave={() => setHoveredTab(null)}
            className={`${
              closed ? 'py-2 px-3' : 'px-4 py-2'
            } flex items-center bg-gray-50 rounded-lg ${
              closed ? 'justify-center' : 'grid grid-cols-[auto_1fr_auto] gap-3'
            }`}
          >
            <FaCoins className="h-5 w-5 flex-shrink-0 text-gray-400" />
            {!closed && (
              <>
                <div className="min-w-0">
                  <span className="text-sm font-medium text-gray-700 truncate block">
                    0 credits
                  </span>
                </div>
                <div className="h-2 w-16 bg-gray-200 rounded-full overflow-hidden flex-shrink-0">
                  <div
                    className="h-full rounded-full bg-gray-300"
                    style={{ width: '0%' }}
                  />
                </div>
              </>
            )}
          </div>
        </div>
      </Tooltip>
    </>
  )}
</div>;
*/
}
